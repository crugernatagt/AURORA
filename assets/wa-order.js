(function () {
  var WA_NUMBER = '5511952891465';

  /* ─── helpers ─────────────────────────────────────── */

  function getProductName() {
    if (window.meta && window.meta.product && window.meta.product.variants) {
      var name = window.meta.product.variants[0] && window.meta.product.variants[0].name;
      if (name) return name.replace(/\s*-\s*Default Title$/i, '').trim();
    }
    var selectors = ['.product__title h1', '.product__title', 'h1.product__title', 'h1'];
    for (var i = 0; i < selectors.length; i++) {
      var el = document.querySelector(selectors[i]);
      if (el && el.textContent.trim()) return el.textContent.trim();
    }
    return document.title;
  }

  function getProductPrice() {
    var selectors = ['.price__current .money', '.price .money', '.price-item--regular', '.price__regular'];
    for (var i = 0; i < selectors.length; i++) {
      var el = document.querySelector(selectors[i]);
      if (el && el.textContent.trim()) return el.textContent.trim();
    }
    if (window.meta && window.meta.product && window.meta.product.variants && window.meta.product.variants[0]) {
      var cents = window.meta.product.variants[0].price;
      return 'R$ ' + (cents / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 });
    }
    return '';
  }

  /* ─── ler campos do app TPO ─────────────────────────
     O TPO sincroniza os valores preenchidos como inputs
     hidden com name="properties[Nome do Campo]" dentro
     do form[action="/cart/add"]. Também lê diretamente
     inputs/selects visíveis como fallback.             */

  function readTPOField(form, fieldName) {
    // hidden input dentro do form
    var inForm = form ? form.querySelector('input[name="properties[' + fieldName + ']"]') : null;
    if (inForm && inForm.value.trim()) return inForm.value.trim();

    // Easify pode colocar o input fora do form — busca no documento inteiro
    var inDoc = document.querySelector('input[name="properties[' + fieldName + ']"]');
    if (inDoc && inDoc.value.trim()) return inDoc.value.trim();

    // fallback: inputs nativos visíveis com label/placeholder relacionado
    var allInputs = document.querySelectorAll('input[type="date"], input[type="time"], select, textarea');
    for (var i = 0; i < allInputs.length; i++) {
      var el = allInputs[i];
      var label = '';
      if (el.id) {
        var lbl = document.querySelector('label[for="' + el.id + '"]');
        if (lbl) label = lbl.textContent;
      }
      var placeholder = el.placeholder || '';
      var combined = (label + ' ' + placeholder).toLowerCase();
      var field = fieldName.toLowerCase();
      if (combined.indexOf(field.split(' ')[0]) !== -1 && el.value.trim()) {
        return el.value.trim();
      }
    }
    return '';
  }

  function readTPODate(form) {
    var val = readTPOField(form, 'Data de Entrega Desejada');
    // native date input fallback
    if (!val) {
      var dateInput = document.querySelector('input[type="date"]');
      if (dateInput && dateInput.value) val = dateInput.value;
    }
    // Easify renders a readonly text input for its custom date picker
    if (!val) {
      var readonlyInputs = document.querySelectorAll('input[type="text"][readonly], input[type="text"][readOnly]');
      for (var i = 0; i < readonlyInputs.length; i++) {
        var v = readonlyInputs[i].value.trim();
        if (/^\d{1,2}[\/\-]\d{1,2}[\/\-]\d{4}$/.test(v)) { val = v; break; }
      }
    }
    if (!val) return '';
    // YYYY-MM-DD → DD/MM/YYYY
    var dashParts = val.split('-');
    if (dashParts.length === 3 && dashParts[0].length === 4) {
      return dashParts[2] + '/' + dashParts[1] + '/' + dashParts[0];
    }
    // MM/DD/YYYY → DD/MM/YYYY (TPO formatDatePicker: "m/d/Y")
    var slashParts = val.split('/');
    if (slashParts.length === 3 && slashParts[2].length === 4) {
      return slashParts[1] + '/' + slashParts[0] + '/' + slashParts[2];
    }
    return val;
  }

  function readTPOTime(form) {
    var val = readTPOField(form, 'Hora da Entrega');
    if (!val) {
      var timeInput = document.querySelector('input[type="time"]');
      if (timeInput && timeInput.value) val = timeInput.value;
    }
    // Easify time picker renders a readonly text input
    if (!val) {
      var readonlyInputs = document.querySelectorAll('input[type="text"][readonly], input[type="text"][readOnly]');
      for (var i = 0; i < readonlyInputs.length; i++) {
        var v = readonlyInputs[i].value.trim();
        if (/^\d{1,2}:\d{2}(:\d{2})?$/.test(v)) { val = v; break; }
      }
    }
    // selects with "hora" in name/label
    if (!val) {
      var selects = document.querySelectorAll('select');
      for (var i = 0; i < selects.length; i++) {
        var s = selects[i];
        var n = (s.name + ' ' + (s.getAttribute('aria-label') || '')).toLowerCase();
        if (n.indexOf('hora') !== -1 && s.value && s.value !== '0') { val = s.value; break; }
      }
    }
    return val;
  }

  function readTPOMessage(form) {
    // "Adicione sua Mensagem " — nota: TPO title tem espaço no final
    var val = readTPOField(form, 'Adicione sua Mensagem ');
    if (!val) val = readTPOField(form, 'Adicione sua Mensagem');
    if (!val) val = readTPOField(form, 'Mensagem');
    if (!val) {
      var ta = document.querySelector('textarea');
      if (ta && ta.value.trim() && ta.placeholder && ta.placeholder.toLowerCase().indexOf('mensagem') !== -1) {
        val = ta.value.trim();
      }
    }
    return val;
  }

  /* Lê extras selecionados pelo Easify/TPO.
     O Easify só escreve os hidden inputs na submissão do form (não no clique do swatch).
     A leitura correta é via estado visual: swatches selecionados recebem a classe
     .tpo_is_checked_swatches. A quantidade fica em .tpo_quantity-selector_input. */
  function readTPOExtras(form) {
    var values = [];

    // 1. Tenta hidden inputs caso já existam (ex: live site após submit)
    var scopes = form ? [form, document] : [document];
    for (var si = 0; si < scopes.length && values.length === 0; si++) {
      var props = scopes[si].querySelectorAll('input[name^="properties["]');
      for (var i = 0; i < props.length; i++) {
        var n = props[i].name.toLowerCase();
        if (n.indexOf('deixe') !== -1 || n.indexOf('especial') !== -1 || n.indexOf('adicional') !== -1 || n.indexOf('extra') !== -1) {
          var v = props[i].value.trim();
          if (v && values.indexOf(v) === -1) values.push(v);
        }
      }
    }

    // 2. Estado visual: .tpo_is_checked_swatches (classe que o Easify adiciona ao selecionar)
    if (values.length === 0) {
      var selected = document.querySelectorAll('.tpo_is_checked_swatches');
      for (var i = 0; i < selected.length; i++) {
        var swatch = selected[i];
        // Nome do produto vem do alt da imagem
        var img = swatch.querySelector('img[alt]');
        var label = img ? img.alt.trim() : '';
        // Fallback: texto do label visível
        if (!label) {
          var textEl = swatch.querySelector('.tpo_swatches-label_position, span, label');
          if (textEl) label = textEl.textContent.replace(/\+R\$[\d,.]+/g, '').replace(/\([^)]*\)/g, '').trim();
        }
        if (!label) continue;
        // Quantidade
        var qtyEl = swatch.querySelector('.tpo_quantity-selector_input');
        var qty = qtyEl ? parseInt(qtyEl.value, 10) || 1 : 1;
        var entry = qty > 1 ? qty + 'x ' + label : label;
        if (values.indexOf(entry) === -1) values.push(entry);
      }
    }

    return values.join(', ');
  }

  /* ─── construir mensagem WA ─────────────────────────── */

  function buildWaMessage(productName, date, time, extras, message) {
    var msg = '🌸 *Pedido — Aurora Flores e Presentes*\n\n';
    msg += '*Produto:* ' + productName + '\n';
    if (date)    msg += '*📅 Data:* ' + date + '\n';
    if (time)    msg += '*⏰ Horário:* ' + time + '\n';
    if (extras)  msg += '*🍫 Adicional:* ' + extras + '\n';
    if (message) msg += '*💌 Mensagem:* ' + message + '\n';
    msg += '\nAguardo o retorno para confirmar endereço e pagamento 😊';
    return msg;
  }

  function buildWaLink(productName, date, time, extras, message) {
    return 'https://wa.me/' + WA_NUMBER + '?text=' + encodeURIComponent(
      buildWaMessage(productName, date, time, extras, message)
    );
  }

  /* ─── UI do card shadcn ─────────────────────────────── */

  function hideShopifyCheckout() {
    var btns = document.querySelectorAll(
      '.product-form__buttons, shopify-accelerated-checkout, .shopify-payment-button, form.installment'
    );
    btns.forEach(function (el) { el.style.display = 'none'; });
    var forms = document.querySelectorAll('form[action="/cart/add"]');
    forms.forEach(function (f) {
      f.addEventListener('submit', function (e) { e.preventDefault(); });
    });
  }

  function updateSummary(card, date, time, extras, message) {
    var rows = [];
    if (date)    rows.push({ icon: '📅', label: 'Data', value: date });
    if (time)    rows.push({ icon: '⏰', label: 'Horário', value: time });
    if (extras)  rows.push({ icon: '🍫', label: 'Adicional', value: extras });
    if (message) rows.push({ icon: '💌', label: 'Mensagem', value: message });

    var summaryEl = card.querySelector('.aw-summary');
    if (!summaryEl) return;

    if (rows.length === 0) {
      summaryEl.style.display = 'none';
      return;
    }

    summaryEl.style.display = 'block';
    summaryEl.innerHTML =
      '<p class="aw-summary__title">Resumo do pedido</p>' +
      '<ul class="aw-summary__list">' +
        rows.map(function (r) {
          return '<li class="aw-summary__item"><span class="aw-summary__icon">' + r.icon + '</span><span class="aw-summary__label">' + r.label + '</span><span class="aw-summary__value">' + r.value + '</span></li>';
        }).join('') +
      '</ul>';
  }

  function injectWaUI() {
    var productForm = document.querySelector('form[action="/cart/add"]');
    if (!productForm) return;

    var productName = getProductName();
    var price = getProductPrice();

    hideShopifyCheckout();

    var container = document.createElement('div');
    container.className = 'aw-card';
    container.innerHTML =
      '<div class="aw-card__header">' +
        '<div class="aw-card__header-left">' +
          '<p class="aw-card__eyebrow">Fazer pedido</p>' +
          (price ? '<p class="aw-card__price">' + price + '</p>' : '') +
        '</div>' +
        '<span class="aw-badge">Disponível</span>' +
      '</div>' +
      '<div class="aw-separator"></div>' +
      /* live summary — começa escondido */
      '<div class="aw-summary" style="display:none;"></div>' +
      /* CTA */
      '<a class="aw-btn" id="aw-wa-btn" href="#" target="_blank" rel="noopener">' +
        '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' +
          '<path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z"/>' +
          '<path d="M12 0C5.373 0 0 5.373 0 12c0 2.124.554 4.118 1.528 5.848L.057 23.5l5.797-1.522A11.94 11.94 0 0 0 12 24c6.627 0 12-5.373 12-12S18.627 0 12 0zm0 21.818a9.818 9.818 0 0 1-5.014-1.373l-.36-.213-3.44.903.919-3.358-.235-.344A9.818 9.818 0 0 1 2.182 12c0-5.42 4.398-9.818 9.818-9.818 5.42 0 9.818 4.398 9.818 9.818 0 5.42-4.398 9.818-9.818 9.818z"/>' +
        '</svg>' +
        'Pedir pelo WhatsApp' +
      '</a>' +
      '<div class="aw-trust">' +
        '<span class="aw-trust__item"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>Pagamento seguro</span>' +
        '<span class="aw-trust__dot"></span>' +
        '<span class="aw-trust__item"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>Até 90 min</span>' +
        '<span class="aw-trust__dot"></span>' +
        '<span class="aw-trust__item"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07A19.5 19.5 0 0 1 4.69 12 19.79 19.79 0 0 1 1.61 3.41 2 2 0 0 1 3.6 1.22h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L7.91 8.96a16 16 0 0 0 6 6l.95-.95a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 21.73 17z"/></svg>Atendimento 24h</span>' +
      '</div>';

    productForm.parentNode.insertBefore(container, productForm.nextSibling);

    /* ─── atualizar link ao clicar (captura tudo na hora) ── */
    var btn = document.getElementById('aw-wa-btn');
    if (btn) {
      btn.addEventListener('click', function (e) {
        e.preventDefault();
        var form = document.querySelector('form[action="/cart/add"]');
        var date    = readTPODate(form);
        var time    = readTPOTime(form);
        var extras  = readTPOExtras(form);
        var message = readTPOMessage(form);
        var url = buildWaLink(productName, date, time, extras, message);
        updateSummary(container, date, time, extras, message);
        window.open(url, '_blank', 'noopener');
      });
    }

    /* ─── atualizar summary ao vivo conforme usuário preenche ── */
    function refresh() {
      var form = document.querySelector('form[action="/cart/add"]');
      var date    = readTPODate(form);
      var time    = readTPOTime(form);
      var extras  = readTPOExtras(form);
      var message = readTPOMessage(form);
      updateSummary(container, date, time, extras, message);
      if (btn) btn.href = buildWaLink(productName, date, time, extras, message);
    }

    // atualiza ao preencher campos
    document.addEventListener('change', refresh);
    document.addEventListener('input', refresh);

    // Easify não dispara change/input ao selecionar swatches — detecta via click com delay
    document.addEventListener('click', function () { setTimeout(refresh, 350); });
    document.addEventListener('pointerup', function () { setTimeout(refresh, 350); });

    // initial — aguarda TPO injetar os campos
    setTimeout(refresh, 1000);
    setTimeout(refresh, 2500);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', injectWaUI);
  } else {
    injectWaUI();
  }
})();
