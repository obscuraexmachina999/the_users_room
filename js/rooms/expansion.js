/* F.U.A. physical expansion: register scenery with the existing house controller.
 * No owner/account, publishing, forum, TV or shop engine is duplicated here. */
(function () {
  'use strict';
  const House = window.House;
  if (!House) return;
  const note = document.getElementById('fuaNote');
  const noteText = document.getElementById('fuaNoteText');
  const returnButton = document.getElementById('fuaReturn');
  const ANGLES = new Map();
  let origin = null;

  function returnState() {
    const section = location.hash.slice(1);
    returnButton.hidden = !(origin && House.owns('room') && section && !House.isRoomAddress(section));
  }

  document.querySelectorAll('[data-fua-scene]').forEach(page => {
    const id = page.dataset.fuaScene, room = page.querySelector('.room');
    const scenes = [...room.querySelectorAll('.scene')];
    let active = scenes.find(s => !s.hidden) || scenes[0];
    function loadScene() {
      const image = active.querySelector('.scene-img');
      room.classList.remove('fua-image-error');
      if (image.dataset.src) {
        image.src = image.dataset.src;
        delete image.dataset.src;
      } else if (image.complete && !image.naturalWidth) room.classList.add('fua-image-error');
      requestAnimationFrame(() => {
        if (House.owns(id)) room.scrollLeft = (room.scrollWidth - room.clientWidth) / 2;
      });
    }
    if (scenes.length > 1) ANGLES.set(id, angle => {
      const next = scenes.find(s => s.dataset.fuaAngle === angle);
      if (!next || next === active) return;
      active.hidden = true;
      active = next;
      active.hidden = false;
      page.querySelectorAll('[data-fua-angle-to]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.fuaAngleTo === angle)));
      loadScene();
    });
    House.register({
      id, hash: id, el: page,
      // Discovery is only a game mechanic, never protection for private assets.
      ...(id === 'hidden-attic' ? {
        canEnter: () => window.Hallway && window.Hallway.atticDiscovered(),
        deniedRoute: 'hallway'
      } : {}),
      enter: loadScene,
      leave() { if (note.open) note.close(); }
    });
    scenes.forEach(scene => scene.querySelector('.scene-img').addEventListener('error', () => {
      if (scene === active && House.owns(id)) room.classList.add('fua-image-error');
    }));
  });

  // Rooms bridge into the existing editor and content screens, then return to
  // the same physical room without constructing another publishing engine.
  document.addEventListener('house:away', () => { origin = null; returnState(); });
  window.addEventListener('hashchange', returnState);
  window.addEventListener('popstate', returnState);
  returnButton.addEventListener('click', () => {
    const destination = origin;
    origin = null;
    if (destination) House.go(destination, returnButton);
    returnState();
  });
  document.addEventListener('click', ev => {
    const button = ev.target.closest('[data-fua-note], [data-fua-section], [data-fua-route], [data-fua-angle-to]');
    if (!button || button.closest('[hidden]')) return;
    const owner = button.closest('[data-fua-scene]');
    if (!owner || !House.owns(owner.dataset.fuaScene)) return;
    if (button.dataset.fuaAngleTo) {
      ANGLES.get(owner.dataset.fuaScene)?.(button.dataset.fuaAngleTo);
    } else if (button.dataset.fuaRoute) {
      House.go(button.dataset.fuaRoute, button);
    } else if (button.dataset.fuaNote) {
      noteText.textContent = button.dataset.fuaNote;
      if (!note.open) note.showModal();
    } else {
      origin = owner.dataset.fuaScene;
      if (button.dataset.fuaSection === 'forum' && window.Forum) window.Forum.open(button.dataset.fuaBoard || null);
      location.hash = button.dataset.fuaSection;
    }
  });
})();
