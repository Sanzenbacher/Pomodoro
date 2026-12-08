/* Kindermodus: Zeit eintragen ohne Uhr.
 *
 * Projekt, Dauer und Tag antippen, dann "Eintragen". Ein Uhr-Projekt wird
 * als fertige Arbeitsphase nachgetragen (zaehlt als Tomate), ein reines
 * Journal-Projekt als Aktivitaet. Beides bringt eine Pflanze in die Welt.
 * Seit 2026-12-07 zeigt die Seite alle Projekte mit data-timer="1": Jeder
 * Eintrag zaehlt als Tomate.
 */
(function () {
    'use strict';

    var project = null, timer = false, minutes = null, daysAgo = 0;
    var saveBtn = document.getElementById('log-save');
    var summary = document.getElementById('log-summary');

    function pick(container, button) {
        container.querySelectorAll('.on').forEach(function (b) { b.classList.remove('on'); });
        button.classList.add('on');
    }

    function render() {
        saveBtn.disabled = !(project && minutes);
        if (!project) { summary.textContent = 'Tipp oben eine Mission an.'; return; }
        if (!minutes) { summary.textContent = 'Wie lange hast du das gemacht?'; return; }
        summary.textContent = project.label + ' · ' + minutes + ' Minuten · ' + (daysAgo ? 'gestern' : 'heute');
    }

    document.getElementById('log-projects').addEventListener('click', function (event) {
        var button = event.target.closest('button.kid-log-project');
        if (!button) { return; }
        pick(this, button);
        project = { id: Number(button.getAttribute('data-id')), label: button.textContent.trim() };
        timer = button.getAttribute('data-timer') === '1';
        render();
    });
    document.getElementById('log-minutes').addEventListener('click', function (event) {
        var button = event.target.closest('button');
        if (!button) { return; }
        pick(this, button);
        minutes = Number(button.getAttribute('data-min'));
        render();
    });
    document.getElementById('log-day').addEventListener('click', function (event) {
        var button = event.target.closest('button');
        if (!button) { return; }
        pick(this, button);
        daysAgo = Number(button.getAttribute('data-days'));
        render();
    });

    /* Beginn: heute endet es jetzt, gestern zur selben Uhrzeit. */
    function start() {
        var end = new Date();
        end.setDate(end.getDate() - daysAgo);
        return new Date(end.getTime() - minutes * 60000).toISOString();
    }

    saveBtn.addEventListener('click', function () {
        if (!project || !minutes) { return; }
        saveBtn.disabled = true;
        var call = timer
            ? Pomo.api('/api/pomodoro/sessions', {
                project_id: project.id, kind: 'work', started_at: start(), minutes: minutes })
            : Pomo.api('/api/pomodoro/journal', {
                kind: 'activity', project_id: project.id, at: start(), minutes: minutes });
        call.then(function (result) {
            if (!result || result.ok === false) {
                Pomo.toast((result && result.reason) || 'Das hat nicht geklappt.');
                saveBtn.disabled = false;
                return;
            }
            Pomo.toast('Super! Eine Tomate mehr 🍅 und eine neue Pflanze in deiner Welt 🌱');
            setTimeout(function () { window.location.reload(); }, 1400);
        });
    });

    document.querySelectorAll('.kid-log-del').forEach(function (button) {
        button.addEventListener('click', function () {
            if (!window.confirm('Diesen Eintrag wieder wegnehmen?')) { return; }
            Pomo.api(button.getAttribute('data-path'), null, 'DELETE').then(function () {
                window.location.reload();
            });
        });
    });
}());
