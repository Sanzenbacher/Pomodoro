/* Was waechst wofuer? -- Uebersicht aller Projekte mit ihrer Pflanze im
 * Garten und im Wald, auf der Projektseite (dort werden Projekte
 * eingerichtet; frueher auf der Biotop-Seite).
 *
 * Daten: #plant-map-data (biotop.targets()). Zeichnen und Namen der Pflanzen
 * aus pomodoro_biotop.js. Eine Aenderung gilt ab jetzt; danach laedt die
 * Seite neu, damit auch die Pflanzenwahl oben am Projekt stimmt.
 */
(function () {
    'use strict';

    var B = window.Biotop, box = document.getElementById('bio-map');
    var source = document.getElementById('plant-map-data');
    if (!B || !box || !source) { return; }

    var targets = JSON.parse(source.textContent);
    var kid = document.getElementById('pomo-root').classList.contains('kid');
    var esc = function (s) {
        return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
        });
    };
    var CAT = { bluete: 'Blüte', blatt: 'Blattpflanze', strauch: 'Strauch, Frucht', pilz: 'Pilz',
                laub: 'Laubbaum', nadel: 'Nadelbaum', unterholz: 'Unterholz' };
    var THEME = { garten: kid ? 'Im Garten' : 'IM GARTEN', wald: kid ? 'Im Wald' : 'IM WALD' };

    var open = null, choice = null;

    function usedBy(th, plant, self) {
        return targets.filter(function (t) { return t !== self && t.plants[th] === plant; })
            .map(function (t) { return t.label; });
    }

    function render() {
        var rows = targets.map(function (t) {
            var cell = function (th) {
                var p = B.PLANTS[t.plants[th]] || { id: t.plants[th], name: t.plants[th], cat: '' };
                var isOpen = open && open.t === t && open.th === th;
                return '<button class="bio-pick ' + (isOpen ? 'open' : '') + '" data-k="' + t.kind + ':' + t.id +
                    '" data-th="' + th + '"><canvas class="bio-icon small" data-plant="' + esc(p.id) + '"></canvas>' +
                    '<div><div class="cg pn">' + esc(p.name) + '</div><div class="ps">' + (CAT[p.cat] || '') + '</div></div></button>';
            };
            var pop = '';
            if (open && open.t === t) {
                var th = open.th, current = t.plants[th];
                pop = '<div class="bio-pop"><div class="label" style="margin-bottom: 10px;">' + THEME[th] +
                    ' · ' + (kid ? 'Pflanze für ' + esc(t.label) : 'PFLANZE FÜR ' + esc(t.label.toUpperCase())) +
                    '</div><div class="bio-pgrid">' +
                    B.plantsOf(th).map(function (p) {
                        var u = usedBy(th, p.id, t);
                        return '<button class="bio-tile ' + (p.id === (choice || current) ? 'cur' : '') + '" data-choose="' + p.id + '">' +
                            '<canvas class="bio-icon big" data-plant="' + p.id + '"></canvas><div class="cg pn">' + esc(p.name) + '</div>' +
                            '<div class="ps">' + CAT[p.cat] + (u.length ? '<br>auch bei ' + esc(u.join(', ')) : '') + '</div></button>';
                    }).join('') + '</div>' +
                    (choice && choice !== current
                        ? '<div class="bio-confirm"><span>Ab jetzt wachsen für <b>' + esc(t.label) + '</b> ' +
                          esc(B.PLANTS[choice].name) + ' statt ' + esc(B.PLANTS[current].name) + '. Was schon gewachsen ist, bleibt.</span>' +
                          '<button class="btn small primary" id="bio-ok">' + (kid ? 'Ja, so!' : 'ÜBERNEHMEN') + '</button>' +
                          '<button class="btn small" id="bio-cancel">' + (kid ? 'Lieber nicht' : 'ABBRECHEN') + '</button></div>'
                        : '') + '</div>';
            }
            var dot = '<span class="dot"' + (t.color ? ' style="background:' + esc(t.color) + '"' : '') + '></span>';
            return '<div class="bio-trow"><div class="who">' + dot + '<div><div class="cg nm">' + esc(t.label) +
                '</div></div></div>' + cell('garten') + cell('wald') + pop + '</div>';
        });
        box.innerHTML = '<div class="bio-thead"><div class="label">' + (kid ? 'Mission' : 'PROJEKT') + '</div>' +
            '<div class="label">' + THEME.garten + '</div><div class="label">' + THEME.wald + '</div></div>' + rows.join('');
        Array.prototype.forEach.call(box.querySelectorAll('[data-plant]'), function (cv) {
            B.drawPlantIcon(cv, cv.getAttribute('data-plant'), 'summer');
        });
    }

    box.addEventListener('click', function (ev) {
        var pick = ev.target.closest('.bio-pick'), tile = ev.target.closest('[data-choose]');
        if (pick) {
            var t = targets.find(function (x) { return x.kind + ':' + x.id === pick.getAttribute('data-k'); });
            var th = pick.getAttribute('data-th');
            open = open && open.t === t && open.th === th ? null : { t: t, th: th };
            choice = null; render(); return;
        }
        if (tile) { choice = tile.getAttribute('data-choose'); render(); return; }
        if (ev.target.id === 'bio-cancel') { open = null; choice = null; render(); return; }
        if (ev.target.id === 'bio-ok') {
            var target = open.t, theme = open.th, plant = choice;
            Pomo.api('/api/pomodoro/biotop/map', { kind: target.kind, id: target.id, theme: theme, plant: plant }).then(function (r) {
                if (!r.ok) { Pomo.toast(r.reason || 'Ging nicht.'); return; }
                Pomo.toast(target.label + ': ab jetzt ' + B.PLANTS[plant].name);
                setTimeout(function () { window.location.reload(); }, 700);
            });
        }
    });

    render();
}());
