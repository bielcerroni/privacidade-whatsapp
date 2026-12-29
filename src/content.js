/* Injetado exclusivamente em https://web.whatsapp.com/. Não lê mensagens nem usa rede. */
(() => {
  'use strict';
  const {KEY, normalize, DEFAULT_SETTINGS} = NEBLINA;
  const root = document.documentElement;
  if (!root) return;
  root.dataset.nbActive = 'true';
  for (const category of NEBLINA.CATEGORIES) root.dataset[`nb${category[0].toUpperCase()}${category.slice(1)}`] = 'true';
  root.style.setProperty('--nb-blur', `${DEFAULT_SETTINGS.blur}px`);

  let current = normalize(DEFAULT_SETTINGS);
  let lastOriginalTitle = document.title || 'WhatsApp';
  const protectedTitle = 'WhatsApp Web • Neblina';
  let titleObserver;
  let domObserver;
  let scanScheduled = false;

  function protectTitle() {
    if (!current.enabled || !current.hideTabTitle) return;
    if (document.title !== protectedTitle) {
      lastOriginalTitle = document.title || lastOriginalTitle;
      document.title = protectedTitle;
    }
  }

  function manageTitle() {
    if (!document.head) return;
    if (!titleObserver) {
      titleObserver = new MutationObserver(() => {
        if (current.enabled && current.hideTabTitle) protectTitle();
      });
      titleObserver.observe(document.head, {childList:true, subtree:true, characterData:true});
    }
    if (current.enabled && current.hideTabTitle) protectTitle();
    else if (document.title === protectedTitle) document.title = lastOriginalTitle;
  }

  function createShield() {
    let shield = document.getElementById('nb-privacy-shield');
    if (!document.body) return;
    if (!shield) {
      shield = document.createElement('div');
      shield.id = 'nb-privacy-shield';
      shield.setAttribute('role', 'dialog');
      shield.setAttribute('aria-label', 'Modo escudo de privacidade');
      const content = document.createElement('div');
      content.className = 'nb-shield-card';
      content.innerHTML = '<span class="nb-shield-mark" aria-hidden="true">✦</span><div class="nb-shield-eyebrow">NEBLINA</div><h1>Suas conversas estão protegidas</h1><p>O WhatsApp Web está temporariamente oculto neste navegador.</p><button type="button" id="nb-unlock">Revelar WhatsApp</button><small>Atalho: Alt + X para ligar/desligar a proteção</small>';
      shield.append(content);
      content.querySelector('button').addEventListener('click', () => {
        chrome.storage.local.get(KEY, (result) => {
          const next = normalize(result[KEY]);
          next.shield = false;
          chrome.storage.local.set({[KEY]: next});
        });
      });
      document.body.append(shield);
    }
    shield.hidden = !(current.enabled && current.shield);
  }

  // Aplica a máscara ao contêiner do nome (não só ao primeiro span):
  // nomes compostos, emojis e sufixos ficam ocultos como uma única unidade.
  function markNameNode(element, width = '128px') {
    if (!(element instanceof HTMLElement) || element.dataset.nbNameMask === 'true') return;
    const ink = getComputedStyle(element).color;
    element.style.setProperty('--nb-mask-ink', ink);
    element.style.setProperty('--nb-mask-surface', findSurfaceColor(element));
    element.style.setProperty('--nb-mask-width', width);
    element.dataset.nbNameMask = 'true';
    element.dataset.nbNameText = 'true'; // compatibilidade com marcadores anteriores
  }

  function findSurfaceColor(element) {
    for (let node = element.parentElement; node; node = node.parentElement) {
      const value = getComputedStyle(node).backgroundColor;
      const rgba = value.match(/[\d.]+/g)?.map(Number) || [];
      if (value.startsWith('rgb(') || (value.startsWith('rgba(') && rgba[3] >= .85)) return value;
    }
    return 'rgb(20, 25, 28)';
  }

  function firstTextNode(container) {
    if (!container) return null;
    const options = container.matches('span, strong, b, h1, h2, p')
      ? [container, ...container.querySelectorAll('span, strong, b, h1, h2, p')]
      : [...container.querySelectorAll('span, strong, b, h1, h2, p')];
    return options.find(node => Array.from(node.childNodes).some(child =>
      child.nodeType === Node.TEXT_NODE && child.textContent.trim().length > 0));
  }

  function markNames() {
    const list = document.getElementById('pane-side');
    if (list) {
      for (const container of list.querySelectorAll('[data-testid="cell-frame-title"], ._ak8q, [data-testid="chatlist-row"] span[title], [role="gridcell"] span[title]')) {
        const title = container.matches('[data-testid="cell-frame-title"], ._ak8q')
          ? container : container.closest('[data-testid="cell-frame-title"], ._ak8q') || container;
        if (!firstTextNode(title)) continue;
        const row = title.closest('[role="row"], [role="gridcell"], [data-testid="chatlist-row"]');
        markNameNode(title, '118px');
      }
    }

    const header = document.querySelector('#main header');
    if (header) {
      const button = header.querySelector('[data-testid="conversation-info-header-button"]');
      const title = header.querySelector('[data-testid="conversation-info-header-chat-title"], [data-testid="conversation-title"], [data-testid="contact-name"], span[title]')
        || (button && firstTextNode(button));
      if (title) {
        markNameNode(title, '148px');
        (button || title).dataset.nbNameZone = 'true';
      }
    }
    const contact = document.querySelector('#side [data-testid="contact-name"]');
    if (contact) {
      markNameNode(contact, '148px');
      contact.dataset.nbNameZone = 'true';
    }
  }


  // A lista de Arquivadas é renderizada em uma vista separada do #pane-side.
  // Identificamos somente o título no topo do painel para não confundir com
  // o atalho "Arquivadas" que aparece na lista de conversas normal.
  function archivedListRoot() {
    const panel = document.getElementById('side') ||
      document.querySelector('[data-testid="archived-chats-list"]');
    if (!panel) return null;
    const bounds = panel.getBoundingClientRect();
    const heading = [...panel.querySelectorAll('h1, h2, h3, [role="heading"], span, div')]
      .find(node => {
        const direct = [...node.childNodes]
          .filter(child => child.nodeType === Node.TEXT_NODE)
          .map(child => child.textContent.trim()).join('');
        const rect = node.getBoundingClientRect();
        return direct === 'Arquivadas' && rect.width > 0 &&
          rect.top >= bounds.top && rect.top < bounds.top + 118;
      });
    if (heading) {
      panel.dataset.nbArchivedView = 'true';
      return panel;
    }
    delete panel.dataset.nbArchivedView;
    return null;
  }

  function markArchivedRows() {
    const panel = archivedListRoot();
    if (!panel) return;
    const panelRect = panel.getBoundingClientRect();
    const rows = new Set(panel.querySelectorAll(
      '[role="row"], [role="gridcell"], [role="listitem"], ' +
      '[data-testid="cell-frame-container"], [data-testid="chatlist-row"], ' +
      '[data-testid*="chat-list-item"], ._ak72'
    ));
    // Fallback: cada chat tem um avatar e uma linha clicável, mesmo sem testid.
    for (const avatar of panel.querySelectorAll('img, [data-testid="avatar"], [data-testid="group-avatar"]')) {
      const imgRect = avatar.getBoundingClientRect();
      if (imgRect.width < 18 || imgRect.width > 95 || imgRect.top < panelRect.top + 110) continue;
      for (let row = avatar.parentElement, depth = 0; row && row !== panel && depth < 7; row = row.parentElement, depth++) {
        const rect = row.getBoundingClientRect();
        if (rect.width >= panelRect.width * .65 && rect.height >= 47 &&
            rect.height <= 125 && rect.top >= panelRect.top + 105) {
          rows.add(row);
          break;
        }
      }
    }

    for (const row of rows) {
      if (!(row instanceof HTMLElement) || row.closest('#nb-privacy-shield')) continue;
      const bounds = row.getBoundingClientRect();
      if (bounds.width < 130 || bounds.height < 38 || bounds.height > 150 ||
          bounds.top < panelRect.top + 105) continue;
      row.dataset.nbArchivedRow = 'true';
      const title = row.querySelector('[data-testid="cell-frame-title"], ._ak8q, [data-testid="chat-list-item-title"]');
      if (title && firstTextNode(title)) markNameNode(title, '118px');
      const preview = row.querySelector('[data-testid="cell-frame-secondary"], ._ak8k, ' +
        '[data-testid="chat-list-item-message"], [data-testid="last-message"]');
      if (preview) preview.dataset.nbArchivedPreview = 'true';
      // Estruturas novas podem não ter classes semânticas. Só marcamos folhas
      // de texto dentro da linha, nunca o contador de mensagens ou os botões.
      const leaves = [...row.querySelectorAll('span, strong, b, p, div')]
        .filter(node => [...node.childNodes].some(child =>
          child.nodeType === Node.TEXT_NODE && child.textContent.trim()));
      for (const leaf of leaves) {
        if (leaf.closest('button, [role="button"], [data-nb-name-mask], [data-nb-archived-preview]')) continue;
        if (leaf.matches('[data-nb-sidebar-time], time') ||
            leaf.closest('[data-testid="cell-frame-time"], [data-testid="chat-list-item-time"]')) continue;
        const rect = leaf.getBoundingClientRect();
        if (rect.left > bounds.left + bounds.width * .76) continue; // horas/contadores
        if (rect.top < bounds.top + bounds.height * .53) leaf.dataset.nbArchivedName = 'true';
        else leaf.dataset.nbArchivedPreview = 'true';
      }
    }
  }


  function markGroupSubtitles() {
    const header = document.querySelector('#main header');
    if (!header) return;
    const button = header.querySelector('[data-testid="conversation-info-header-button"]');
    if (!button) return;
    const semantic = button.querySelector(
      '[data-testid="conversation-info-header-chat-subtitle"], ' +
      '[data-testid="chat-subtitle"], [data-testid="conversation-subtitle"]'
    );
    if (semantic && !semantic.closest('[data-nb-name-mask]')) {
      semantic.dataset.nbGroupSubtitle = 'true';
      return;
    }
    // A linha secundária de um grupo pode conter nomes separados por vírgulas.
    // O conteúdo só é inspecionado localmente para reconhecer a região visual.
    for (const node of button.querySelectorAll('span, div')) {
      if (node.closest('[data-nb-name-mask], [data-nb-group-subtitle]')) continue;
      const direct = [...node.childNodes].filter(child => child.nodeType === Node.TEXT_NODE)
        .map(child => child.textContent.trim()).join('');
      if (direct.includes(',') && direct.length > 4) {
        node.dataset.nbGroupSubtitle = 'true';
        break;
      }
    }
  }

  function markPinnedPreview() {
    const main = document.getElementById('main');
    const header = main?.querySelector('header');
    if (!main || !header) return;
    const h = header.getBoundingClientRect();
    const nearHeader = node => {
      const r = node.getBoundingClientRect();
      return r.width > 0 && r.height > 0 &&
        r.top >= h.bottom - 9 && r.top < h.bottom + 110;
    };
    const semantic = main.querySelectorAll(
      '[data-testid="pinned-message-text"], [data-testid="pinned-message-preview"], ' +
      '[data-testid="pinned-msg-text"], [data-testid="pinned-message-content"]'
    );
    for (const element of semantic) if (nearHeader(element)) {
      element.dataset.nbPinnedPreview = 'true';
    }
    // Fallback: a barra logo abaixo do cabeçalho possui o ícone de fixação.
    for (const pin of main.querySelectorAll(
      '[data-icon="pin"], [data-icon="pinned"], [data-testid="pinned-message-icon"], ' +
      '[data-testid="pinned-msg-icon"], [aria-label*="fixad" i]'
    )) {
      if (!nearHeader(pin)) continue;
      let bar = pin.parentElement;
      while (bar && bar !== main) {
        const r = bar.getBoundingClientRect();
        if (r.width > main.clientWidth * .45 && r.height >= 30 && r.height < 100 &&
            nearHeader(bar)) break;
        bar = bar.parentElement;
      }
      if (!bar || bar === main) continue;
      for (const node of bar.querySelectorAll('span, strong, b, p, div')) {
        if (node === pin || node.contains(pin) ||
            node.closest('button, [role="button"], [data-nb-pinned-preview]')) continue;
        const directText = [...node.childNodes].some(child =>
          child.nodeType === Node.TEXT_NODE && child.textContent.trim());
        if (directText) node.dataset.nbPinnedPreview = 'true';
      }
    }
  }

  function markSidebarTimes() {
    const lists = [document.getElementById('pane-side'), archivedListRoot()].filter(Boolean);
    if (!lists.length) return;
    const timePattern = /^(?:[01]?\d|2[0-3]):[0-5]\d$/;
    const datePattern = /^\d{1,2}\/\d{1,2}\/(?:\d{2}|\d{4})$/;
    for (const list of lists) for (const node of list.querySelectorAll('span, time, div')) {
      if (node.dataset.nbSidebarTime === 'true') continue;
      if (node.children.length > 2) continue;
      const direct = Array.from(node.childNodes)
        .filter(child => child.nodeType === Node.TEXT_NODE)
        .map(child => child.textContent.trim()).filter(Boolean).join('');
      if (timePattern.test(direct) || datePattern.test(direct) || direct === 'Ontem') {
        node.dataset.nbSidebarTime = 'true';
      }
    }
  }

  function isCircular(element) {
    if (!element) return false;
    const radius = getComputedStyle(element).borderTopLeftRadius;
    if (radius.includes('%')) return parseFloat(radius) >= 35;
    const px = parseFloat(radius) || 0;
    const size = element.getBoundingClientRect();
    return size.width > 0 && px >= Math.min(size.width, size.height) * .38;
  }

  function tagAvatar(image) {
    const preferred = image.closest('[data-testid="avatar"], [data-testid="default-user"], [data-testid="default-group"], [data-testid="group-avatar"]');
    const candidates = [preferred, image.parentElement, image.parentElement?.parentElement].filter(Boolean);
    const rect = image.getBoundingClientRect();
    const frame = candidates.find((node) => {
      const box = node.getBoundingClientRect();
      return box.width >= rect.width * .8 && box.height >= rect.height * .8 &&
        box.width <= Math.max(84, rect.width * 1.7) && box.height <= Math.max(84, rect.height * 1.7) &&
        (isCircular(node) || node === preferred);
    });
    if (frame) {
      frame.dataset.nbAvatarFrame = 'true';
      frame.dataset.nbAvatarKind = 'image';
      if (getComputedStyle(frame).position === 'static') frame.style.position = 'relative';
      frame.style.overflow = 'hidden';
      frame.style.borderRadius = '50%';
    }
    image.dataset.nbAvatarImage = 'true';
  }

  function markAvatars() {
    const photos = document.querySelectorAll('#pane-side img, #main img, #side img, [data-testid="avatar"] img, [data-testid="group-avatar"] img');
    for (const img of photos) {
      if (img.dataset.nbAvatarImage) continue;
      const inList = Boolean(img.closest('#pane-side [role="row"], #pane-side [role="gridcell"], #pane-side [data-testid="chatlist-row"], [data-nb-archived-row]'));
      const inHeader = Boolean(img.closest('#main header, #side header'));
      const semantic = Boolean(img.closest('[data-testid*="avatar"], [data-testid*="profile"], [data-testid*="participant"]'));
      const inMain = Boolean(img.closest('#main'));
      const insideMessage = Boolean(img.closest('[data-testid="msg-container"], [data-testid="media-viewer"]'));
      const rect = img.getBoundingClientRect();
      const smallRound = inMain && !insideMessage && rect.width >= 22 && rect.height >= 22 &&
        rect.width <= 72 && rect.height <= 72 &&
        (isCircular(img) || isCircular(img.parentElement) || isCircular(img.parentElement?.parentElement));
      if (inList || inHeader || semantic || smallRound) tagAvatar(img);
    }

    for (const avatar of document.querySelectorAll('#main [style*="background-image"], #main [role="img"], #pane-side [style*="background-image"], #pane-side [role="img"]')) {
      if (avatar.dataset.nbAvatarFrame || avatar.closest('[data-nb-avatar-frame]')) continue;
      if (avatar.closest('[data-testid="msg-container"], [data-testid="media-viewer"]')) continue;
      const rect = avatar.getBoundingClientRect();
      if (rect.width < 22 || rect.height < 22 || rect.width > 72 || rect.height > 72) continue;
      if (!isCircular(avatar) && !isCircular(avatar.parentElement)) continue;
      avatar.dataset.nbAvatarFrame = 'true';
      avatar.dataset.nbAvatarKind = 'background';
      if (getComputedStyle(avatar).position === 'static') avatar.style.position = 'relative';
      avatar.style.overflow = 'hidden';
      avatar.style.borderRadius = '50%';
    }

    for (const avatar of document.querySelectorAll('#pane-side [data-testid="avatar"], #main [data-testid="avatar"], #main [data-testid="default-group"]')) {
      if (avatar.dataset.nbAvatarFrame || avatar.closest('[data-nb-avatar-frame]')) continue;
      const size = avatar.getBoundingClientRect();
      if (size.width < 20 || size.height < 20 || size.width > 100) continue;
      avatar.dataset.nbAvatarFrame = 'true';
      avatar.dataset.nbAvatarKind = 'background';
      if (getComputedStyle(avatar).position === 'static') avatar.style.position = 'relative';
      avatar.style.overflow = 'hidden';
      avatar.style.borderRadius = '50%';
    }
  }

  let hoveredAvatar = null;
  let hoveredHeaderName = null;
  let pendingPointer = null;
  let pointerScheduled = false;

  function setHoveredHeaderName(next) {
    if (hoveredHeaderName === next) return;
    if (hoveredHeaderName) delete hoveredHeaderName.dataset.nbNameHover;
    hoveredHeaderName = next;
    if (hoveredHeaderName) hoveredHeaderName.dataset.nbNameHover = 'true';
  }

  // O WhatsApp pode posicionar uma camada transparente sobre o nome; por isso
  // :hover do span/botão não é confiável. Detectamos apenas a área do título,
  // sem alterar ou ler o texto mostrado pelo contato.
  function updateHeaderNameHover(x, y) {
    if (!current.enabled || !current.revealOnHover || !current.categories.names) {
      setHoveredHeaderName(null);
      return;
    }
    const header = document.querySelector('#main header');
    if (!header) { setHoveredHeaderName(null); return; }
    let next = null;
    for (const name of header.querySelectorAll('[data-nb-name-mask]')) {
      const rect = name.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) continue;
      // Pequena margem cobre as camadas de clique, mas não os botões de chamada.
      if (x >= rect.left - 8 && x <= rect.right + 8 &&
          y >= rect.top - 8 && y <= rect.bottom + 8) {
        next = name;
        break;
      }
    }
    setHoveredHeaderName(next);
  }

  function setHoveredAvatar(next) {
    if (hoveredAvatar === next) return;
    if (hoveredAvatar) delete hoveredAvatar.dataset.nbAvatarHover;
    hoveredAvatar = next;
    if (hoveredAvatar) hoveredAvatar.dataset.nbAvatarHover = 'true';
  }

  // Em algumas versões um botão cobre a imagem e impede :hover no <img>.
  // A posição do ponteiro no círculo resolve sem clicar, sem ler conteúdo.
  function updateAvatarHover(x, y) {
    if (!current.enabled || !current.revealOnHover || !current.categories.avatars) {
      setHoveredAvatar(null);
      return;
    }
    let match = null;
    let area = Infinity;
    for (const element of document.querySelectorAll('[data-nb-avatar-frame], [data-nb-avatar-image]')) {
      if (element.matches('[data-nb-avatar-image]') && element.closest('[data-nb-avatar-frame]')) continue;
      const rect = element.getBoundingClientRect();
      if (rect.width < 16 || rect.height < 16 || rect.width > 110 || rect.height > 110) continue;
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = (x - cx) / (rect.width / 2);
      const dy = (y - cy) / (rect.height / 2);
      if (dx * dx + dy * dy <= 1 && rect.width * rect.height < area) {
        match = element;
        area = rect.width * rect.height;
      }
    }
    setHoveredAvatar(match);
  }


  let hoveredMedia = null;
  let hoveredMediaMessage = null;

  function setHoveredMedia(next, message) {
    if (hoveredMedia !== next) {
      if (hoveredMedia) delete hoveredMedia.dataset.nbMediaHover;
      hoveredMedia = next;
      if (hoveredMedia) hoveredMedia.dataset.nbMediaHover = 'true';
    }
    if (hoveredMediaMessage !== message) {
      if (hoveredMediaMessage) delete hoveredMediaMessage.dataset.nbMessageHover;
      hoveredMediaMessage = message;
      if (hoveredMediaMessage) hoveredMediaMessage.dataset.nbMessageHover = 'true';
    }
  }

  // O botão de opções do WhatsApp às vezes cobre a imagem e intercepta o hover.
  // Usamos apenas a geometria dos elementos; não acessamos conteúdo da mídia.
  function updateMediaHover(x, y) {
    if (!current.enabled || !current.revealOnHover ||
        (!current.categories.media && !current.categories.messages)) {
      setHoveredMedia(null, null);
      return;
    }
    const main = document.getElementById('main');
    if (!main) {setHoveredMedia(null, null); return;}
    const bounds = main.getBoundingClientRect();
    if (x < bounds.left || x > bounds.right || y < bounds.top || y > bounds.bottom) {
      setHoveredMedia(null, null);
      return;
    }
    let next = null;
    let area = Infinity;
    const candidates = main.querySelectorAll([
      '#main [data-testid="msg-container"] :is(img, video, canvas, [data-testid*="sticker"], [data-testid*="emoji"])',
      '#main :is(.message-in, .message-out) :is([data-testid*="sticker"], [data-testid*="emoji"])'
    ].join(', '));
    for (const node of candidates) {
      if (node.matches('[data-nb-avatar-image]') || node.closest('[data-nb-avatar-frame]')) continue;
      const rect = node.getBoundingClientRect();
      if (rect.width < 12 || rect.height < 12 || rect.width > 600 || rect.height > 600) continue;
      if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) continue;
      const size = rect.width * rect.height;
      if (size < area) {next = node; area = size;}
    }
    setHoveredMedia(next, next?.closest('[data-testid="msg-container"]') || null);
  }

  document.addEventListener('pointermove', event => {
    pendingPointer = [event.clientX, event.clientY];
    if (pointerScheduled) return;
    pointerScheduled = true;
    requestAnimationFrame(() => {
      pointerScheduled = false;
      if (pendingPointer) {
        updateAvatarHover(...pendingPointer);
        updateHeaderNameHover(...pendingPointer);
        updateMediaHover(...pendingPointer);
      }
    });
  }, {passive:true, capture:true});
  document.addEventListener('pointerleave', () => {
    setHoveredAvatar(null);
    setHoveredHeaderName(null);
    setHoveredMedia(null, null);
  });

  /* O WhatsApp monta o preview da resposta fora do editor, às vezes sem data-testid.
     Só marcamos a região de texto junto ao compositor e nunca o botão de cancelar. */
  function markReplyPreviews() {
    const main = document.getElementById('main');
    if (!main) return;
    const composer = main.querySelector('footer [contenteditable="true"], footer [role="textbox"], [data-testid="conversation-compose-box-input"]');
    const footer = composer?.closest('footer') || main.querySelector('footer');
    if (!footer) return;
    const editor = composer || footer;
    const editBox = editor.getBoundingClientRect();
    if (editBox.width < 40) return;

    const isNearEditor = (element) => {
      if (!(element instanceof HTMLElement) || element.contains(editor)) return false;
      if (element.closest('[data-testid="msg-container"], [data-testid="media-viewer"]')) return false;
      const rect = element.getBoundingClientRect();
      return rect.width >= 80 && rect.height >= 18 && rect.height <= 155 &&
        rect.bottom > editBox.top - 170 && rect.top <= editBox.top + 12 &&
        rect.left < editBox.right && rect.right > editBox.left;
    };

    const semantic = '[data-testid="quoted-message-preview"], [data-testid="reply-preview"], [data-testid="composer-reply-preview"], [data-testid="reply-quoted-message"], [data-testid="reply-preview-container"], [data-testid="quoted-message-container"]';
    for (const candidate of main.querySelectorAll(semantic)) {
      if (!isNearEditor(candidate)) continue;
      candidate.dataset.nbReplyPreview = 'true';
    }

    // Fallback da interface atual: resposta no bloco imediatamente acima do campo.
    // Limitado aos ancestrais próximos do footer, evitando mensagens do histórico.
    const roots = [footer, footer.parentElement, footer.parentElement?.parentElement].filter(Boolean);
    for (const scope of roots) {
      for (const candidate of scope.querySelectorAll('div, section, article')) {
        if (candidate.dataset.nbReplyPreview === 'true' || !isNearEditor(candidate)) continue;
        if (candidate.matches('button, [role="button"]') || candidate.closest('[data-nb-reply-preview]')) continue;
        const controls = candidate.querySelectorAll('button, [role="button"], [data-icon="x"], [data-icon="close"], [data-testid*="cancel-reply"]');
        const closers = [...controls].filter(node =>
          /cancel|close|fechar|descartar|resposta|reply/i.test(node.getAttribute('aria-label') || node.getAttribute('data-testid') || '') ||
          node.matches('[data-icon="x"], [data-icon="close"]')
        );
        // A barra de resposta tem o X fora da área citada. Ao encontrar a barra,
        // protegemos o filho de conteúdo sem mascarar o controle de fechar.
        if (closers.length === 0) continue;
        const possible = [...candidate.children].filter(node =>
          node instanceof HTMLElement && isNearEditor(node) &&
          !closers.some(close => node === close || node.contains(close))
        );
        const content = possible.sort((a,b) => b.getBoundingClientRect().width - a.getBoundingClientRect().width)[0];
        if (content) content.dataset.nbReplyPreview = 'true';
      }
    }
  }


  /* 0.1.9 — Arquivadas reais, identificadas por archived-drawer/archived-chatlist. */
  function markRealArchivedList() {
    const list = document.querySelector('[data-testid="archived-drawer"] [data-testid="archived-chatlist"]');
    if (!list) return;
    for (const node of list.querySelectorAll(
      '[data-testid="cell-frame-title"] [title], [data-testid="cell-frame-label"] [title]'
    )) {
      if (node instanceof HTMLElement) markNameNode(node, '118px');
    }
    for (const image of list.querySelectorAll('[data-testid="cell-frame-container"] img:not(.emoji)')) {
      if (image instanceof HTMLImageElement && !image.dataset.nbAvatarImage) tagAvatar(image);
    }
  }

  /* Mensagem fixada: os textos e o tipo da mensagem compartilham uma faixa
     próxima ao cabeçalho, sem envolver o ícone de fixação. */
  function markPinnedBarFromMessageSymbol() {
    const main = document.getElementById('main');
    const header = main?.querySelector('header');
    if (!main || !header) return;
    const headerBottom = header.getBoundingClientRect().bottom;
    for (const symbol of main.querySelectorAll('[data-testid="chat-msg-symbol"]')) {
      if (symbol.closest('[data-testid="msg-container"], [data-testid="archived-chatlist"]')) continue;
      const box = symbol.getBoundingClientRect();
      if (box.width <= 0 || box.top < headerBottom - 12 || box.top > headerBottom + 140) continue;
      const content = symbol.parentElement;
      if (!content || !content.querySelector('span[dir="ltr"], span[dir="auto"]')) continue;
      content.dataset.nbPinnedPreview = 'true';
    }
  }

  function scanDom() {
    scanScheduled = false;
    markNames();
    markArchivedRows();
    markSidebarTimes();
    markGroupSubtitles();
    markPinnedPreview();
    markAvatars();
    markReplyPreviews();
    markRealArchivedList();
    markPinnedBarFromMessageSymbol();
  }

  function scheduleScan() {
    if (scanScheduled) return;
    scanScheduled = true;
    requestAnimationFrame(scanDom);
  }

  function watchDom() {
    if (!document.body || domObserver) return;
    scanDom();
    domObserver = new MutationObserver((records) => {
      const relevant = records.some(record => {
        if (record.type === 'childList' || record.type === 'characterData') return true;
        // Fotos podem aparecer ao trocar somente src/srcset (sem novo nó).
        // Não observamos data-* nem estilos escritos pela própria extensão.
        return record.type === 'attributes' &&
          record.target instanceof HTMLImageElement &&
          (record.attributeName === 'src' || record.attributeName === 'srcset');
      });
      if (relevant) scheduleScan();
    });
    domObserver.observe(document.body, {
      childList:true, subtree:true, characterData:true,
      attributes:true, attributeFilter:['src','srcset']
    });
  }

  function apply(settings) {
    current = normalize(settings);
    root.dataset.nbActive = String(current.enabled);
    root.dataset.nbReveal = current.revealOnHover ? 'hover' : 'never';
    root.dataset.nbShield = String(current.shield);
    root.style.setProperty('--nb-blur', `${current.blur}px`);
    for (const category of NEBLINA.CATEGORIES) {
      root.dataset[`nb${category[0].toUpperCase()}${category.slice(1)}`] = String(current.categories[category]);
    }
    manageTitle();
    createShield();
    if (!current.enabled || !current.revealOnHover || !current.categories.avatars) setHoveredAvatar(null);
    if (!current.enabled || !current.revealOnHover || !current.categories.names) setHoveredHeaderName(null);
    if (!current.enabled || !current.revealOnHover || (!current.categories.media && !current.categories.messages)) setHoveredMedia(null, null);
    scheduleScan();
  }

  chrome.storage.local.get(KEY, (result) => apply(result[KEY]));
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes[KEY]) apply(changes[KEY].newValue);
  });
  document.addEventListener('DOMContentLoaded', () => {
    manageTitle();
    createShield();
    watchDom();
  }, {once:true});
  if (document.readyState !== 'loading') watchDom();
})();
