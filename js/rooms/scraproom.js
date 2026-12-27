/* The Scrap Room: behind Door 5 in the hallway (#scraproom). It is on the right side of the house, the side the
 * satellite dish is on, so its window looks out at the dish.
 *
 * It is trashed on purpose: this is where the ideas that didn't make it go. No content yet: the only thing to do here
 * is go back to the hallway. The photo loads the first time the room is entered. */
(function () {
  'use strict';
  const page = document.getElementById('scraproom'), scene = document.getElementById('scraproomScene');
  if (!page || !scene || !window.House) return;

  function enter() {
    const img = scene.querySelector('img[data-src]');
    if (img) { img.src = img.dataset.src; img.removeAttribute('data-src'); }
    // On narrow screens the room pans: start at the window and the dish, which are on the right.
    requestAnimationFrame(() => { scene.scrollLeft = scene.scrollWidth * .82 - scene.clientWidth / 2; });
  }

  // Opened by its address there is no way in to retrace, and the house would step back to The User's room. The exit here
  // always leads to the hallway, so go there, in place of this address. Returns false when the house can step back itself.
  function toHallway() {
    if (history.state && history.state.fitmHouse === 'scraproom') return false;
    history.replaceState(null, '', '#hallway');
    window.House.go('hallway');
    return true;
  }
  page.addEventListener('click', ev => { if (ev.target.closest('[data-house-back]') && toHallway()) ev.stopPropagation(); });

  window.House.register({ id: 'scraproom', hash: 'scraproom', el: page, enter, escape: toHallway });
})();
