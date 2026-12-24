const lateTerms = [
  'The Client has three calendar days after the final payment due date to pay the outstanding balance.',
  'After that period, a one-time charge of 15% of the unpaid, undisputed final balance may apply,',
  'to the extent permitted by applicable law. The charge does not compound or recur.',
  'The Provider shall send written notice showing the unpaid balance and the late charge.',
  'The Client shall promptly notify the Provider of any invoice dispute and pay the undisputed portion.'
];
const domainNotes = new Map([
  ['included', 'Domain registration is included in the invoice total.'],
  ['excluded', 'Domain registration is excluded from the invoice total.']
]);
const money = cents => (cents / 100).toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2});
const showDate = value => value.split('-').reverse().join('/');
const clean = value => String(value ?? '').trim().replace(/\s+/g, ' ');
const customerLine = (label, value) => value ? label + value : '';

function cents(value, label) {
  if (!value) return null;
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(value)) throw new Error(label + ' must be a non-negative INR amount with up to two decimal places.');
  return Math.round(Number(value) * 100);
}

function breakdown(values) {
  const items = Object.keys(values).filter(key => /^service\d+$/.test(key)).map((key, i) => {
    const description = values[key].trim();
    const amount = cents(clean(values['cost' + key.slice(7)]), 'Item ' + (i + 1));
    if (!description || amount === null) throw new Error('Enter a description and amount for item ' + (i + 1) + '.');
    return {description, amount};
  });
  if (!items.length) throw new Error('Add a service to the breakdown.');
  const total = items.reduce((sum, item) => sum + item.amount, 0);
  if (total > 99999999999) throw new Error('Total exceeds the invoice limit.');
  return {items, total};
}

let itemId = 0;
function addItem(box) {
  const id = ++itemId;
  const row = document.createElement('div');
  row.className = 'service-item';
  row.innerHTML = `<label class="service-description"><span>Service description</span><textarea required name="service${id}" rows="2" placeholder="e.g. Website development"></textarea></label>
    <label class="service-amount"><span>Amount (INR)</span><div class="service-money"><span aria-hidden="true">₹</span><input required inputmode="decimal" name="cost${id}" placeholder="0.00"></div></label>
    <button class="button small quiet service-remove" type="button" data-remove-item aria-label="Remove service item">Remove</button>`;
  box.querySelector('[data-items]').append(row);
  return row;
}

function refreshTotal(box) {
  const total = box.querySelector('[name=total]');
  const active = box.querySelector('[name=itemized]').checked;
  if (active !== total.readOnly) {
    if (active) total.dataset.manual = total.value;
    else total.value = total.dataset.manual || '';
    total.readOnly = active;
  }
  const group = box.querySelector('fieldset');
  group.hidden = group.disabled = !active;
  if (!active) return;
  if (!group.querySelector('textarea')) addItem(box);
  const amounts = [...group.querySelectorAll('input')];
  group.querySelectorAll('[data-remove-item]').forEach(b => b.disabled = amounts.length === 1);
  try {
    total.value = (amounts.reduce((sum, input) => sum + (cents(input.value.trim(), 'Amount') || 0), 0) / 100).toFixed(2);
  } catch { total.value = ''; }
}

if (typeof document !== 'undefined') {
  document.addEventListener('input', event => {
    const box = event.target.closest('[data-breakdown]');
    if (box) refreshTotal(box);
  });
  document.addEventListener('click', event => {
    const box = event.target.closest('[data-breakdown]');
    if (!box) return;
    if (event.target.closest('[data-add-item]')) addItem(box).querySelector('textarea').focus();
    else if (event.target.closest('[data-remove-item]')) event.target.closest('.service-item').remove();
    else return;
    refreshTotal(box);
  });
}

async function asset(name, parse) {
  const response = await fetch(new URL(name, import.meta.url));
  if (!response.ok) throw new Error('The document template could not be loaded.');
  return response[parse]();
}

export async function createDocument(kind, values, pdfLib, load = asset, reserve) {
  const v = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, clean(value)]));
  if (!v.brand || !v.phone) throw new Error('Enter the brand name and phone number.');
  const {PDFDocument, StandardFonts} = pdfLib;
  const pdf = await PDFDocument.load(await load(kind + '.pdf', 'arrayBuffer'));
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const page = pdf.getPage(0);
  function draw(value, x, y, width, size = 10, right = false) {
    if (!value) return;
    let measured;
    try {
      measured = font.widthOfTextAtSize(value, size);
    } catch {
      throw new Error('A character in the document cannot be printed by this template. Use Latin letters and standard punctuation.');
    }
    const fitted = measured > width ? size * width / measured : size;
    if (fitted < 7.5) throw new Error('One of the entries is too long for the template. Shorten it and try again.');
    page.drawText(value, {x: right ? x - font.widthOfTextAtSize(value, fitted) : x, y: page.getHeight() - y, size: fitted, font});
  }

  const bill = kind === 'invoice' && v.itemized ? breakdown(values) : null;
  const total = bill ? bill.total : cents(v.total, 'Project value');
  if (kind === 'invoice') {
    const amount = cents(v.advanceAmount, 'Advance amount');
    const paid = v.advanceStatus === 'paid';
    const unpaid = v.advanceStatus === 'unpaid';
    if (amount !== null && !paid && !unpaid) throw new Error('Select Paid or Unpaid for the advance amount.');
    if (amount !== null && total !== null && amount > total) throw new Error('Advance exceeds the project value.');
    if (paid && amount === 0) throw new Error('Enter a positive paid amount or select Unpaid.');
    const received = paid ? amount : unpaid ? 0 : null;
    const balance = total === null || (paid && amount === null) ? null : total - (received ?? 0);
    let status = '';
    if (paid) status = balance === 0 ? 'Paid in full' : 'Advance paid';
    else if (unpaid) status = 'Advance unpaid';
    draw(v.brand, 36, 208, 250);
    draw(v.person, 63, 223, 222);
    draw(v.phone, 36, 238, 250);
    draw(v.email, 36, 253, 250);
    draw(v.address, 36, 268, 250);

    draw(v.date && showDate(v.date), 359, 223, 200);
    draw(v.project, 359, 238, 200);
    draw(status, 381, 253, 178);
    const description = String(values.description ?? '').trim();
    const lines = [];
    const prices = new Map();
    function wrap(description) {
      for (const paragraph of description.split(/\r\n?|\n/)) {
        let line = '';
        for (const word of clean(paragraph).split(' ')) {
          const candidate = line ? line + ' ' + word : word;
          if (font.widthOfTextAtSize(candidate, 10) <= 335) {
            line = candidate;
            continue;
          }
          if (line) lines.push(line);
          line = '';
          for (const char of word) {
            if (font.widthOfTextAtSize(line + char, 10) > 335) {
              lines.push(line);
              line = '';
            }
            line += char;
          }
        }
        lines.push(line);
      }
    }
    if (bill) {
      if (description) wrap(description);
      for (const item of bill.items) {
        prices.set(lines.length, money(item.amount));
        wrap(item.description);
      }
    } else {
      if (total !== null) prices.set(0, money(total));
      wrap(description || v.project || '');
    }
    const overflow = lines.length > 4;
    const first = overflow ? 3 : 4;
    lines.slice(0, first).forEach((line, i) => draw(line, 36, 354 + i * 12, 335));
    for (const [index, price] of prices) {
      if (index >= first) break;
      draw('1', 388, 354 + index * 12, 30);
      draw(price, 557, 354 + index * 12, 130, 10, true);
    }
    if (overflow) draw(bill ? 'Breakdown continues on next page' : 'Service description continues on next page', 36, 390, 335, 9);
    for (const [y, amount] of [[433, total], [461, received], [489, balance], [517, balance]]) {
      draw(amount === null ? '' : money(amount), 557, y, 190, 10, true);
    }
    draw(domainNotes.get(v.domain), 36, 568, 520);
    if (unpaid && amount !== null) {
      draw('Advance requested (unpaid): INR ' + money(amount), 36, 582, 520);
    }
    const reference = await reserve();
    if (!/^VCT-[A-F0-9]{12}$/.test(reference)) throw new Error('Could not reserve an invoice number. Please retry.');
    draw(reference, 359, 208, 200);
    if (overflow) {
      const {width, height} = page.getSize();
      const capacity = Math.floor((height - 108) / 14);
      for (let i = first; i < lines.length; i += capacity) {
        const extra = pdf.addPage([width, height]);
        extra.drawText((bill ? 'Service breakdown' : 'Service description') + ' (continued) - ' + reference,
          {x: 36, y: height - 42, size: 12, font});
        lines.slice(i, i + capacity).forEach((line, j) => {
          const price = prices.get(i + j);
          if (price) extra.drawText(price, {x: 557 - font.widthOfTextAtSize(price, 10), y: height - 72 - j * 14, size: 10, font});
          if (line) extra.drawText(line, {x: 36, y: height - 72 - j * 14, size: 10, font});
        });
        if (bill && i + capacity >= lines.length) {
          const label = 'Total amount (INR)   ' + money(total);
          extra.drawText(label, {x: 557 - font.widthOfTextAtSize(label, 11), y: height - 90 - (lines.length - i) * 14, size: 11, font});
        }
      }
    }
  } else {
    const rows = await load('agreement-lines.json', 'json');
    const advance = total === null ? null : Math.round(total / 2);
    const balance = total === null ? null : total - advance;
    const lines = [
      [customerLine('Agreement reference: ', v.reference), customerLine('Effective date: ', v.date && showDate(v.date))].filter(Boolean).join('     '),
      customerLine('Legal name / trading name: ', v.provider),
      customerLine('Authorized representative: ', v.signer),
      customerLine('Address: ', v.providerAddress),
      customerLine('Email / contact: ', v.providerContact),
      'Legal / business name: ' + v.brand,
      customerLine('Authorized representative: ', v.person),
      customerLine('Address: ', v.address),
      [customerLine('Email: ', v.email), 'Contact: ' + v.phone].filter(Boolean).join('  |  '),
      customerLine('Website / project: ', v.project),
      customerLine('Approved quotation / scope reference: ', v.quote),
      customerLine('Deliverables, pages and features: ', v.scope),
      customerLine('Estimated delivery: ', v.delivery),
      customerLine('Included revision rounds: ', v.revisions),
      customerLine('Post-launch defect support: ', v.support),
      total === null ? '' : 'Total agreed project fee: INR ' + money(total),
      customerLine('Applicable taxes (if any): ', v.taxes),
      'Advance (50%)' + (advance === null ? '' : ': INR ' + money(advance)) + ' — due upon signing or advance invoice, before work begins.',
      'Final balance (50%)' + (balance === null ? '' : ': INR ' + money(balance)) + ' — due upon completion and notice that the website is ready for handover. Final',
      ...lateTerms
    ];
    rows.forEach(([x, y], index) => draw(lines[index], x, y, 510, 9));
  }
  return pdf.save();
}

export function documentPanel({lead, activities, api, today, panel, details, fields, field, form, notify, downloadApi}) {
  const price = activities.find(item => item.kind === 'won')?.details?.price;
  const projects = ['Billing system', 'Website', 'Logos', 'Social media package'];
  const selected = projects.find(name => (lead.product || '').toLowerCase().startsWith(name.toLowerCase().replace(/s$/, '')));
  const shared = invoice => [
    field('brand', 'Brand name', {value: lead.brand, required: true}),
    field('phone', 'Phone number', {type: 'tel', value: lead.phone || lead.whatsapp || lead.alternate, required: true}),
    field('person', 'Client representative', {value: lead.owner}),
    field('email', 'Client email', {value: lead.email, type: 'email'}),
    field('address', 'Billing address'),
    field('project', 'Project', invoice ? {
      choices: [['', 'Select project'], ...projects], value: selected || ''
    } : {value: lead.product}),
    invoice ? '' : field('total', 'Project value (INR)', {value: price == null ? '' : String(price)})
  ];
  const download = kind => async (values, element) => {
    const pdfLib = await import('./pdf-lib.min.js');
    const requestKey = element.dataset.documentRequest ||= crypto.randomUUID();
    let reference = kind === 'agreement' ? clean(values.reference) || 'AGR-' + requestKey.replace(/-/g,'').slice(0,12).toUpperCase() : '';
    const reserve = async () => {
      const result = await api('invoice-number', {requestKey});
      reference = result.reference;
      return reference;
    };
    const input={...values, ...(kind==='agreement'?{reference}:{})};
    const bytes = await createDocument(kind, input, pdfLib, asset, reserve);
    const amountPaise=kind==='invoice' && input.itemized ? breakdown(input).total : cents(clean(input.total),'Project value');
    const pdf = await new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>resolve(String(reader.result).split(',')[1]);
      reader.onerror=()=>reject(new Error('Could not prepare PDF for the archive.'));
      reader.readAsDataURL(new Blob([bytes],{type:'application/pdf'}));
    });
    const saved=await api('generated-document',{requestKey,kind,reference,brand:clean(input.brand),project:clean(input.project),date:clean(input.date),amountPaise,lead:lead.id??null,pdf});
    await downloadApi('generated-document/'+saved.id);
    delete element.dataset.documentRequest;
    notify('PDF saved to the document library and downloaded.');
  };
  return '<div class="document-options">' + (
    details('Generate invoice', form(fields(...shared(true),
      field('advanceStatus', 'Advance status', {choices: [
        ['', 'Not specified'], ['paid', 'Paid'], ['unpaid', 'Unpaid']
      ]}),
      field('advanceAmount', 'Advance amount (INR)'),
      field('date', 'Issue date', {type: 'date', value: today()}),
      field('description', 'Service description', {type: 'textarea', full: true}),
      `<div class="full" data-breakdown>
        <label class="check"><input type="checkbox" name="itemized">Add cost breakdown</label>
        <fieldset class="service-breakdown" hidden disabled><legend>Service breakdown</legend>
          <p class="muted">List each service and its price. The invoice total updates automatically.</p>
          <div data-items></div>
          <button type="button" class="button small service-add" data-add-item>+ Add service</button>
        </fieldset>
        ${field('total', 'Total amount (INR)', {value: price == null ? '' : String(price)})}
      </div>`,
      `<fieldset class="full"><legend>Domain registration (optional)</legend>
        <div class="actions">
          <label class="check"><input type="checkbox" name="domain" value="included" data-domain-choice>Domain included</label>
          <label class="check"><input type="checkbox" name="domain" value="excluded" data-domain-choice>Domain excluded</label>
        </div>
      </fieldset>`,

    ), download('invoice'), 'Download invoice PDF')) +
    details('Generate agreement', form(fields(...shared(),
      field('reference', 'Agreement reference'), field('date', 'Effective date', {type: 'date'}),
      field('provider', 'Provider legal or trading name'), field('signer', 'Provider representative'),
      field('providerAddress', 'Provider address'), field('providerContact', 'Provider email and phone'),
      field('quote', 'Quotation or scope reference'), field('scope', 'Deliverables and features'),
      field('delivery', 'Estimated delivery'), field('revisions', 'Included revision rounds'),
      field('support', 'Post-launch defect support'), field('taxes', 'Tax treatment')
    ), download('agreement'), 'Download agreement PDF'))) + '</div>';
}
