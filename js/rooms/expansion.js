/* F.U.A. physical expansion: register scenery with the existing house controller.
 * No owner/account, publishing, forum or shop engine is duplicated here. */
(function () {
  'use strict';
  const House = window.House;
  if (!House) return;
  const note = document.getElementById('fuaNote');
  const noteText = document.getElementById('fuaNoteText');

  document.querySelectorAll('[data-fua-scene]').forEach(page => {
    const id = page.dataset.fuaScene, room = page.querySelector('.room');
    const image = page.querySelector('img[data-src]');
    House.register({
      id, hash: id, el: page,
      // Discovery is only a game mechanic, never protection for private assets.
      ...(id === 'hidden-attic' ? {
        canEnter: () => window.Hallway && window.Hallway.atticDiscovered(),
        deniedRoute: 'hallway'
      } : {}),
      enter() {
        if (image.dataset.src) {
          image.src = image.dataset.src;
          delete image.dataset.src;
        }
        requestAnimationFrame(() => {
          if (House.owns(id)) room.scrollLeft = (room.scrollWidth - room.clientWidth) / 2;
        });
      },
      leave() { if (note.open) note.close(); }
    });
    image.addEventListener('error', () => {
      if (image.dataset.src || !House.owns(id)) return;
      room.classList.add('fua-image-error');
    });
  });

  // These are bridges to existing published sections, not counterfeit storefronts or broadcasts.
  document.addEventListener('click', ev => {
    const button = ev.target.closest('[data-fua-note], [data-fua-section], [data-fua-route]');
    if (!button || button.closest('[hidden]')) return;
    const owner = button.closest('[data-fua-scene]');
    if (!owner || !House.owns(owner.dataset.fuaScene)) return;
    if (button.dataset.fuaRoute) {
      House.go(button.dataset.fuaRoute, button);
    } else if (button.dataset.fuaNote) {
      noteText.textContent = button.dataset.fuaNote;
      if (!note.open) note.showModal();
    } else {
      location.hash = button.dataset.fuaSection;
    }
  });
})();
