"""Pomodoro -- eigenstaendige Fassung.

Das Modul ist so geschnitten, dass es als 13. Feature-Modul nach
GameDevTools wandern kann: routes/, data/, templates/, static/ liegen dort
genauso. Beim Umzug sind vier Stellen anzupassen, alles andere wandert
unveraendert mit:

    1  Blueprint in app.py registrieren, dazu pomodoro.init_db()
    2  Sidebar-Link unter Development
    3  Metriken in helpers._gather_all_metrics() fuer Overview
    4  static/css/pomodoro.css auf die Variablen aus theme.css setzen

Gehostet (config.yaml: server.mode: hosted, KONZEPT-ACCOUNTS.md): Konten mit
Anmeldung, alle Daten verschluesselt, waitress statt Entwicklungsserver,
hinter einem Reverse Proxy mit HTTPS.

Start:
    python app.py                 Server, Browser selbst oeffnen
    python app.py --window        eigenes Fenster via pywebview
    python app.py --page /pomodoro/stats
"""

import sys
import threading
import webbrowser

from flask import Flask, redirect

from data import pomodoro, profiles
from data.appconfig import CONFIG, hosted, server_address, server_running
from routes.pomodoro import bp as pomodoro_bp


def create_app():
    app = Flask(__name__)
    # Vorlagen bei jeder Anfrage neu lesen. Ohne das haelt Flask sie im
    # Cache, und eine geaenderte .html braucht einen Serverneustart --
    # bei einer lokalen App ist das den Bruchteil einer Millisekunde nicht wert.
    app.config["TEMPLATES_AUTO_RELOAD"] = True
    if hosted():
        _setup_hosted(app)
    app.register_blueprint(pomodoro_bp)
    if not hosted():
        # Einmalig: bisherige Daten in den Ordner des ersten Profils.
        profiles.migrate()
        # Wessen Daten Merge Requests ohne ?profile= liest -- fest eintragen.
        profiles.ensure_feed_profile()
        # Nur auf localhost: Testprofil mit Testknoepfen im Biotop.
        profiles.ensure_test_profile()
        # Jedes Profil einmal oeffnen: Schema, Migration und Recovery -- damit
        # auch der Timer eines gerade nicht gewaehlten Profils weiterlaeuft.
        for profile in profiles.all_profiles():
            with profiles.as_profile(profile["id"]):
                pomodoro.init_db()

    @app.route("/")
    def index():
        return redirect("/pomodoro")

    @app.after_request
    def no_cache(response):
        # Lokale App: nie aus dem Cache, sonst sieht man alte Paletten.
        response.headers["Cache-Control"] = "no-store"
        return response

    return app


def _setup_hosted(app):
    """Konten (KONZEPT-ACCOUNTS.md): Schluessel pruefen, auth.db anlegen,
    Ablauffrist geloeschter Konten, Timer aller Profile scharf machen."""
    from data import accounts
    from routes.auth import bp as auth_bp

    accounts.init()  # wirft CryptoConfigError ohne Schluessel -- nicht starten
    accounts.purge_deleted()
    # Zuerst: Die Origin-Pruefung (CSRF) laeuft vor allem anderen.
    app.register_blueprint(auth_bp)
    if CONFIG["server"].get("behind_proxy", True):
        from werkzeug.middleware.proxy_fix import ProxyFix
        app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1, x_host=1)
    # Mit dem Masterschluessel kann der Server jedes Profil oeffnen -- der
    # Watchdog laeuft also auch, wenn niemand angemeldet ist.
    for account_id in accounts.active_accounts():
        with profiles.as_account(account_id):
            for profile in profiles.all_profiles():
                with profiles.as_profile(profile["id"]):
                    pomodoro.init_db()


def _open_browser(url):
    """Genau ein Tab. Unter Linux ueber xdg-open (den Standardbrowser des
    Desktops), wie start-linux.sh: Pythons webbrowser startet Opera, das sich
    mit einem Fehlercode verabschiedet, wenn es schon laeuft -- webbrowser
    haelt das fuer gescheitert und oeffnet die Adresse ein zweites Mal."""
    import shutil
    import subprocess
    opener = shutil.which("xdg-open") if sys.platform.startswith("linux") else None
    if opener:
        subprocess.Popen([opener, url], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    else:
        webbrowser.open(url)


def _lan_address():
    """Die Adresse dieses Rechners im WLAN, ohne etwas zu senden: Ein UDP-
    Socket waehlt nur die Route, verbunden wird nichts."""
    import socket
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as probe:
            probe.connect(("10.255.255.255", 1))
            return probe.getsockname()[0]
    except OSError:
        return None


def main():
    args = sys.argv[1:]
    page = "/pomodoro"
    if "--page" in args:
        page = args[args.index("--page") + 1]

    host, port = server_address()
    # 0.0.0.0 = auch im WLAN erreichbar (iPad, Handy). Der eigene Browser
    # oeffnet trotzdem localhost; die Netzadresse steht in der Konsole.
    local_host = "127.0.0.1" if host in ("0.0.0.0", "::") else host
    url = "http://%s:%d%s" % (local_host, port, page)
    # Vor create_app: Eine zweite Instanz wuerde sonst Daten umziehen,
    # waehrend die erste noch in die alte Datenbank schreibt -- und
    # danach ohnehin am belegten Port scheitern.
    if server_running(local_host, port):
        print("Pomodoro laeuft schon auf http://%s:%d -- erst beenden." % (host, port))
        sys.exit(1)
    try:
        app = create_app()
    except (profiles.MigrationError, _crypto_error()) as exc:
        # Ohne die richtige Ablage nicht starten: Sonst entstuende ein leeres
        # Profil, waehrend die eigentlichen Daten daneben liegen.
        print(exc)
        sys.exit(1)

    if hosted():
        # Ein Prozess mit Threads: Die Timer leben im Prozess.
        from waitress import serve
        print("Pomodoro (gehostet) laeuft auf http://%s:%d" % (host, port))
        serve(app, host=host, port=port, threads=int(CONFIG["server"].get("threads") or 8))
        return

    if "--window" in args:
        try:
            import webview
        except ImportError:
            print("pywebview fehlt -- starte stattdessen im Browser.")
        else:
            threading.Thread(
                target=lambda: app.run(host=host, port=port, debug=False,
                                       use_reloader=False),
                daemon=True).start()
            webview.create_window("GameDev Tools -- Pomodoro", url,
                                  width=1360, height=920)
            webview.start()
            return

    if "--no-browser" not in args:
        threading.Timer(1.0, lambda: _open_browser(url)).start()

    print("Pomodoro laeuft auf %s" % url)
    if local_host != host:
        lan = _lan_address()
        if lan:
            print("Im WLAN (iPad, Handy): http://%s:%d/pomodoro" % (lan, port))
    app.run(host=host, port=port, debug="--debug" in args, use_reloader=False)


def _crypto_error():
    """CryptoConfigError, ohne cryptography im lokalen Betrieb zu brauchen."""
    if not hosted():
        return profiles.MigrationError
    from data.crypto import CryptoConfigError
    return CryptoConfigError


if __name__ == "__main__":
    main()
