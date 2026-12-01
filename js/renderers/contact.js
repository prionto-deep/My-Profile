/**
 * Contact form renderer and EmailJS browser integration.
 * The EmailJS public key is intended for browser use; no private token belongs here.
 */

const EMAILJS_SERVICE_ID = 'service_me1ogl7';
const EMAILJS_TEMPLATE_ID = 'template_avk1o57';
const EMAILJS_PUBLIC_KEY = 'TSPf3gOIbWhF6kcBX';
const EMAILJS_TIMEOUT_MS = 20_000;
const DUPLICATE_COOLDOWN_MS = 60_000;

let lastSubmission = { hash: '', timestamp: 0 };
let isSubmitting = false;
let emailJsInitialized = false;

function hashSubmission(data) {
  return JSON.stringify([data.name, data.email, data.subject, data.message]).toLowerCase();
}

function escapeTemplateHtml(value) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;');
}

function getEmailJs() {
  const sdk = window.emailjs;
  if (!sdk || typeof sdk.send !== 'function' || typeof sdk.init !== 'function') return null;

  if (!emailJsInitialized) {
    sdk.init({
      publicKey: EMAILJS_PUBLIC_KEY,
      blockHeadless: true,
      limitRate: { id: 'portfolio-contact', throttle: 10_000 },
    });
    emailJsInitialized = true;
  }

  return sdk;
}

function sendWithTimeout(sdk, templateParams) {
  let timeoutId;
  const timeout = new Promise((_, reject) => {
    timeoutId = window.setTimeout(() => {
      reject(new Error('EMAILJS_TIMEOUT'));
    }, EMAILJS_TIMEOUT_MS);
  });

  const request = Promise.resolve().then(() =>
    sdk.send(EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_ID, templateParams)
  );
  return Promise.race([request, timeout]).finally(() => window.clearTimeout(timeoutId));
}

export function renderContact(profile) {
  const { contact } = profile;
  if (!contact) return;

  const headingEl = document.getElementById('contact-heading');
  if (headingEl) headingEl.textContent = contact.heading;

  const subEl = document.getElementById('contact-subheading');
  if (subEl) subEl.textContent = contact.subheading;

  const fieldsContainer = document.getElementById('contact-fields');
  if (fieldsContainer) {
    fieldsContainer.innerHTML = contact.fields.map((field) => {
      const requiredAttr = field.required ? 'required' : '';
      const labelClass = field.required ? 'form-label required' : 'form-label';
      const maxLength = {
        name: 100,
        email: 254,
        subject: 160,
        message: 5000,
      }[field.name];

      if (field.type === 'textarea') {
        return `
          <div class="form-field">
            <label class="${labelClass}" for="field-${field.name}">${field.label}</label>
            <textarea
              id="field-${field.name}"
              name="${field.name}"
              class="form-textarea"
              placeholder="${field.placeholder}"
              ${requiredAttr}
              aria-required="${field.required}"
              maxlength="${maxLength}"
              rows="4"
            ></textarea>
            <span class="field-error" id="error-${field.name}" role="alert"></span>
          </div>
        `;
      }

      return `
        <div class="form-field">
          <label class="${labelClass}" for="field-${field.name}">${field.label}</label>
          <input
            id="field-${field.name}"
            name="${field.name}"
            type="${field.type}"
            class="form-input"
            placeholder="${field.placeholder}"
            ${requiredAttr}
            aria-required="${field.required}"
            maxlength="${maxLength}"
            autocomplete="${field.type === 'email' ? 'email' : field.name === 'name' ? 'name' : 'off'}"
          />
          <span class="field-error" id="error-${field.name}" role="alert"></span>
        </div>
      `;
    }).join('');
  }

  const submitBtn = document.getElementById('contact-submit');
  const submitLabel = submitBtn?.querySelector('.btn-label');
  if (submitLabel) submitLabel.textContent = contact.submitLabel;

  const form = document.getElementById('contact-form');
  const statusEl = document.getElementById('contact-status');
  if (!form || !statusEl) return;

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (isSubmitting) return;

    form.querySelectorAll('.field-error').forEach((el) => { el.textContent = ''; });
    form.querySelectorAll('.error').forEach((el) => {
      el.classList.remove('error');
      el.removeAttribute('aria-invalid');
    });
    statusEl.className = 'contact-status';
    statusEl.textContent = '';

    const formData = {
      name: form.querySelector('[name="name"]')?.value?.trim().replace(/[\r\n]+/g, ' ') || '',
      email: form.querySelector('[name="email"]')?.value?.trim() || '',
      subject: form.querySelector('[name="subject"]')?.value?.trim().replace(/[\r\n]+/g, ' ') || '',
      message: form.querySelector('[name="message"]')?.value?.replace(/\r\n?/g, '\n').trim() || '',
      honeypot: form.querySelector('[name="bot-field"]')?.value?.trim() || '',
    };

    let hasErrors = false;
    if (formData.name.length < 2 || formData.name.length > 100) {
      setFieldError(form, 'name', 'Enter your name (2–100 characters).');
      hasErrors = true;
    }

    if (
      formData.email.length > 254
      || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)
    ) {
      setFieldError(form, 'email', 'Enter a valid email address.');
      hasErrors = true;
    }

    if (!formData.subject || formData.subject.length > 160) {
      setFieldError(form, 'subject', 'Enter a subject (up to 160 characters).');
      hasErrors = true;
    }

    if (formData.message.length < 10 || formData.message.length > 5000) {
      setFieldError(form, 'message', 'Write a message (10–5,000 characters).');
      hasErrors = true;
    }

    if (hasErrors) {
      statusEl.className = 'contact-status error';
      statusEl.textContent = 'Please check the highlighted fields.';
      return;
    }

    if (formData.honeypot) {
      statusEl.className = 'contact-status error';
      statusEl.textContent = 'This submission could not be processed. Please try again.';
      return;
    }

    const hash = hashSubmission(formData);
    if (
      hash === lastSubmission.hash
      && Date.now() - lastSubmission.timestamp < DUPLICATE_COOLDOWN_MS
    ) {
      statusEl.className = 'contact-status error';
      statusEl.textContent = 'This message was just submitted. Please wait before trying again.';
      return;
    }

    let sdk;
    try {
      sdk = getEmailJs();
    } catch {
      sdk = null;
    }
    if (!sdk) {
      statusEl.className = 'contact-status error';
      statusEl.textContent = 'Email service is unavailable. Please try again later.';
      return;
    }

    isSubmitting = true;
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.classList.add('btn--loading');
    }
    statusEl.className = 'contact-status loading';
    statusEl.textContent = 'Sending your message…';
    if (submitLabel) submitLabel.textContent = 'Sending…';

    const templateParams = {
      from_name: escapeTemplateHtml(formData.name),
      from_email: formData.email,
      subject: escapeTemplateHtml(formData.subject),
      message: escapeTemplateHtml(formData.message),
    };

    try {
      await sendWithTimeout(sdk, templateParams);
      lastSubmission = { hash, timestamp: Date.now() };
      statusEl.className = 'contact-status success';
      statusEl.textContent = contact.successMessage || 'Your message was sent.';
      statusEl.classList.add('contact-status--animate');
      form.reset();
    } catch (error) {
      if (error?.message === 'EMAILJS_TIMEOUT') {
        lastSubmission = { hash, timestamp: Date.now() };
        statusEl.className = 'contact-status error';
        statusEl.textContent = 'Sending timed out. Delivery is unconfirmed; please check your inbox before resending.';
      } else {
        console.warn('[contact] EmailJS submission failed.');
        statusEl.className = 'contact-status error';
        statusEl.textContent = contact.errorMessage || 'Your message could not be sent. Please try again.';
      }
    } finally {
      isSubmitting = false;
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.classList.remove('btn--loading');
      }
      if (submitLabel) submitLabel.textContent = contact.submitLabel;
    }
  });
}

function setFieldError(form, fieldName, message) {
  const input = form.querySelector(`[name="${fieldName}"]`);
  const errorEl = document.getElementById(`error-${fieldName}`);
  if (input) {
    input.classList.add('error');
    input.setAttribute('aria-invalid', 'true');
  }
  if (errorEl) errorEl.textContent = message;
}
