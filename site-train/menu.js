// The main menu, the same on every public page. Change it here only. Also adds "Skip to content" to every page.
(() => {
  const page = location.pathname.split('/').pop() || 'index.html', home = page === 'index.html', box = document.getElementById('menu');
  if (box) {
    const mine = page === 'ticket.html' ? ['ticket.html', 'Our ticket'] : ['register.html', 'Register'];
    const links = [['index.html', 'Home'], ['index.html#tracks', 'Tracks'], ['index.html#timeline', 'Timeline'], ['index.html#prizes', 'Prizes'], ['index.html#faq', 'Rules and FAQ'], ['about.html', 'About'], ['b-rig.html', 'B-RIG'], mine];
    const link = ([to, name], more = '') => `<a href="${home && to.includes('#') ? to.slice(10) : to}"${to === page ? ' aria-current="page"' : ''}${more}>${name}</a>`;
    box.innerHTML = `${home ? '' : '<a class="home" href="index.html">Block<span>Catalyst</span></a>'}
      <button class="open-menu" type="button" aria-expanded="false" aria-controls="links">Menu</button>
      <nav id="links" aria-label="Main">${links.map(l => link(l)).join('')}</nav>
      ${link(['login.html', 'Log in'], ' id="login-link"')}<button class="link" id="logout" type="button" data-busy="Logging out…" hidden>Log out</button>`;
    const button = box.querySelector('.open-menu'), nav = box.querySelector('nav');
    const set = on => { nav.classList.toggle('shown', on); button.setAttribute('aria-expanded', on); button.textContent = on ? 'Close' : 'Menu'; };
    button.onclick = () => set(!nav.classList.contains('shown'));
    nav.addEventListener('click', e => { if (e.target.closest('a')) set(false); });
    document.addEventListener('click', e => { if (!box.contains(e.target)) set(false); });
    box.addEventListener('keydown', e => { if (e.key === 'Escape' && nav.classList.contains('shown')) { set(false); button.focus(); } });
  }
  const skip = document.createElement('a');
  skip.className = 'skip'; skip.href = '#main'; skip.textContent = 'Skip to content';
  skip.onclick = e => {
    e.preventDefault();
    const main = [...document.querySelectorAll('main')].find(m => m.offsetParent || m.getClientRects().length);
    if (main) { main.tabIndex = -1; main.focus({ preventScroll: true }); main.scrollIntoView({ behavior: 'instant' }); }
  };
  document.body.prepend(skip);
})();
