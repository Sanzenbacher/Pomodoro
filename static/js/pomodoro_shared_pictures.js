/* Bild aus einem anderen Profil (Projektseite).
 *
 * Erst ein Klick auf den Knopf laedt die Bilder der anderen Profile dieses
 * Kontos; ein Klick auf eines kopiert es zur gewaehlten Mission. Vorher
 * sieht und nutzt kein Profil die Bilder eines anderen.
 */
(function () {
    'use strict';

    var detail = document.getElementById('detail');
    var openBtn = document.getElementById('shared-open');
    var box = document.getElementById('shared-pics');
    if (!detail || !openBtn || !box) { return; }
    var projectId = Number(detail.getAttribute('data-id'));
    var kid = document.getElementById('pomo-root').classList.contains('kid');

    function el(tag, cls, text) {
        var node = document.createElement(tag);
        if (cls) { node.className = cls; }
        if (text) { node.textContent = text; }
        return node;
    }

    openBtn.addEventListener('click', function () {
        if (!box.hidden) { box.hidden = true; return; }
        box.hidden = false;
        box.textContent = kid ? 'Einen Moment …' : 'LÄDT …';
        fetch('/api/pomodoro/shared-pictures', { credentials: 'same-origin' })
            .then(function (r) { return r.json(); })
            .then(function (result) {
                box.textContent = '';
                var pics = (result && result.pictures) || [];
                if (!pics.length) {
                    box.appendChild(el('div', 'note', kid ? 'In den anderen Profilen gibt es noch keine Bilder.'
                                                          : 'Die anderen Profile haben keine Bilder.'));
                    return;
                }
                box.appendChild(el('div', 'note', kid ? 'Tipp auf ein Bild, dann bekommt deine Mission eine Kopie davon.'
                                                      : 'Klick übernimmt eine Kopie; das Original bleibt im anderen Profil.'));
                var grid = el('div', 'shared-grid');
                pics.forEach(function (p) {
                    var b = el('button', 'shared-pic');
                    b.type = 'button';
                    var img = el('img');
                    img.alt = '';
                    img.src = '/pomodoro/media/shared/' + encodeURIComponent(p.profile) + '/' + encodeURIComponent(p.thumb);
                    b.appendChild(img);
                    b.appendChild(el('span', 'shared-label', p.label));
                    b.appendChild(el('span', 'shared-from', p.profile_name));
                    b.addEventListener('click', function () {
                        var q = kid ? 'Das Bild „' + p.label + '“ von ' + p.profile_name + ' für diese Mission nehmen?'
                                    : 'Bild „' + p.label + '“ aus ' + p.profile_name + ' übernehmen?';
                        if (!window.confirm(q)) { return; }
                        Pomo.api('/api/pomodoro/projects/' + projectId + '/image/copy',
                                 { profile: p.profile, project: p.project }).then(function (r) {
                            if (!r || r.ok === false) { Pomo.toast((r && r.reason) || 'Ging nicht.'); return; }
                            window.location.href = '/pomodoro/projects?project=' + projectId;
                        });
                    });
                    grid.appendChild(b);
                });
                box.appendChild(grid);
            }, function () { box.textContent = 'Ging nicht.'; });
    });
}());
