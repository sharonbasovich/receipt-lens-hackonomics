// Run: node tests/receipt-lens-regression.test.cjs
// Source-level DOM harness; not a substitute for real browser or AT testing.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const html = fs.readFileSync(process.argv[2] || path.join(__dirname, '..', 'index.html'), 'utf8');
const moduleScript = html.match(/<script type="module">([\s\S]*?)<\/script>/);
assert.ok(moduleScript, 'Receipt Lens module exists');

function harness() {
  const defaults = {
    aPrice: ['400', 0, 10000000], aWeight: ['500', 1, 100000],
    bPrice: ['400', 0, 10000000], bWeight: ['400', 1, 100000]
  };
  const nodes = Object.fromEntries(['effect', 'units', 'equivalent', 'sticker', 'threshold', 'compact-result', 'download-note']
    .map(id => [id, { textContent: '', addEventListener() {} }]));
  let activeElement = null;
  const fields = Object.entries(defaults).map(([name, [defaultValue, min, max]]) => ({
    name, defaultValue, value: defaultValue, badInput: false, attributes: {},
    get valueAsNumber() {
      return this.badInput || this.value.trim() === '' ? NaN : Number(this.value);
    },
    get validity() {
      const n = this.valueAsNumber;
      return { valid: Number.isInteger(n) && n >= min && n <= max };
    },
    setAttribute(k, v) { this.attributes[k] = v; },
    removeAttribute(k) { delete this.attributes[k]; },
    focus() { activeElement = this; }
  }));
  const fieldByName = name => fields.find(f => f.name === name);
  const handlers = {};
  const form = {
    elements: { namedItem: fieldByName },
    querySelectorAll: () => fields,
    addEventListener: (event, handler) => { handlers[event] = handler; }
  };
  const document = {
    querySelector: () => form,
    getElementById: id => nodes[id],
    get activeElement() { return activeElement; }
  };
  vm.runInNewContext(moduleScript[1], { document }, { timeout: 1000 });
  const edit = (name, value, badInput = false) => {
    const field = fieldByName(name);
    field.focus();
    field.value = value;
    field.badInput = badInput;
    handlers.input();
    assert.equal(document.activeElement, field, 'input refresh must not steal focus');
  };
  const assertInvalid = (expected, names) => {
    assert.equal(nodes.effect.textContent, 'Comparison unavailable');
    assert.equal(nodes['compact-result'].textContent, 'Comparison unavailable. Check ' + names.join(', ') + '.');
    assert.equal(nodes.equivalent.textContent, '', 'stale equivalent comparison must clear');
    assert.equal(nodes.sticker.textContent, '', 'stale sticker comparison must clear');
    assert.equal(nodes.threshold.textContent, '', 'stale threshold must clear');
    assert.ok(nodes.units.textContent.startsWith('Check ' + names.join(', ') + '. '));
    for (const field of fields) {
      if (expected.includes(field.name)) {
        assert.equal(field.attributes['aria-invalid'], 'true', field.name);
        assert.equal(field.attributes['aria-describedby'], 'units', field.name);
      } else {
        assert.equal(field.attributes['aria-invalid'], undefined, field.name);
        assert.equal(field.attributes['aria-describedby'], undefined, field.name);
      }
    }
  };
  const assertValid = (effect, units) => {
    assert.equal(nodes.effect.textContent, effect);
    assert.equal(nodes['compact-result'].textContent, effect, 'compact result must match the existing computed effect');
    assert.equal(nodes.units.textContent, units);
    assert.match(nodes.equivalent.textContent, /Equivalent comparison, not an actual checkout price/);
    assert.notEqual(nodes.sticker.textContent, '');
    assert.notEqual(nodes.threshold.textContent, '');
    for (const field of fields) {
      assert.equal(field.attributes['aria-invalid'], undefined, field.name);
      assert.equal(field.attributes['aria-describedby'], undefined, field.name);
    }
  };
  const restore = () => {
    const resetButton = { name: 'Restore sample' };
    activeElement = resetButton;
    let prevented = false;
    handlers.reset({ preventDefault() { prevented = true; } });
    assert.equal(prevented, true, 'reset handler prevents native reset racing refresh');
    assert.equal(document.activeElement, resetButton, 'reset must not steal focus');
    for (const field of fields) assert.equal(field.value, field.defaultValue);
  };
  return { edit, restore, assertInvalid, assertValid };
}

test('comparison status is a named atomic live region', () => {
  assert.match(html, /<div id="reading" role="status" aria-atomic="true">/);
  assert.match(html, /<p id="units"><\/p>/);
  assert.match(html, /<p id="compact-result" aria-hidden="true"><\/p>/);
  assert.equal((html.match(/\brole="status"/g) || []).length, 1, 'sole status region');
  assert.doesNotMatch(html, /id="compact-result"[^>]*(?:\brole=|\baria-live=)/);
});

test('partial receipt edits, corrections, and reset clear stale output and ARIA errors', () => {
  const app = harness();
  const sample = 'Earlier: $0.80 per 100 g (from 500 g). Later: $1.00 per 100 g (from 400 g).';
  const equal = 'Earlier: $0.80 per 100 g (from 500 g). Later: $0.80 per 100 g (from 400 g).';
  app.assertValid('25% more for the same amount', sample);
  app.edit('bPrice', '');
  app.assertInvalid(['bPrice'], ['Later price']);
  app.edit('bPrice', '', true);  // browser number-input badInput, e.g. partial minus
  app.assertInvalid(['bPrice'], ['Later price']);
  app.edit('bPrice', '320');
  app.assertValid('Same cost for the same amount', equal);
  app.edit('aWeight', '');
  app.assertInvalid(['aWeight'], ['Earlier weight']);
  app.edit('bWeight', '400.5');
  app.assertInvalid(['aWeight', 'bWeight'], ['Earlier weight', 'Later weight']);
  app.edit('aWeight', '500');
  app.assertInvalid(['bWeight'], ['Later weight']);
  app.edit('bWeight', '400');
  app.assertValid('Same cost for the same amount', equal);
  app.edit('bPrice', '10000001');
  app.assertInvalid(['bPrice'], ['Later price']);
  app.edit('aPrice', '-1');
  app.edit('aWeight', '0');
  app.edit('bWeight', '0');
  app.assertInvalid(['aPrice', 'aWeight', 'bPrice', 'bWeight'], ['Earlier price', 'Earlier weight', 'Later price', 'Later weight']);
  app.restore();
  app.assertValid('25% more for the same amount', sample);
});
