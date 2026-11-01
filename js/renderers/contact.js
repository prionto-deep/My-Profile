/**
 * contact.js — Contact form renderer with backend API integration
 * ─────────────────────────────────────────────────────────────
 * Submits to /.netlify/functions/send-message instead of Netlify Forms.
 * Features: validation, loading states, success/error animations,
 * duplicate submission protection, honeypot spam check.
 */

// ── Duplicate submission protection ─────────────────────────
let lastSubmissionHash = '';
let isSubmitting = false;

function hashSubmission(data) {
  return `${data.name}|${data.email}|${data.message}`.toLowerCase();
}

export function renderContact(profile) {
  const { contact } = profile;
  if (!contact) return;

  // Heading + subheading
  const headingEl = document.getElementById('contact-heading');
  if (headingEl) headingEl.textContent = contact.heading;

  const subEl = document.getElementById('contact-subheading');
  if (subEl) subEl.textContent = contact.subheading;

  // Dynamically render form fields from JSON
  const fieldsContainer = document.getElementById('contact-fields');
  if (fieldsContainer) {
    fieldsContainer.innerHTML = contact.fields.map((field) => {
      const requiredAttr = field.required ? 'required' : '';
      const labelClass   = field.required ? 'form-label required' : 'form-label';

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
            autocomplete="${field.type === 'email' ? 'email' : field.name === 'name' ? 'name' : 'off'}"
          />
          <span class="field-error" id="error-${field.name}" role="alert"></span>
        </div>
      `;
    }).join('');
  }

  // Update submit label from JSON
  const submitBtn = document.getElementById('contact-submit');
  if (submitBtn) {
    submitBtn.querySelector('.btn-label').textContent = contact.submitLabel;
  }

  // ── Form submission handler ─────────────────────────────
  const form = document.getElementById('contact-form');
  const statusEl = document.getElementById('contact-status');

  if (!form || !statusEl) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    if (isSubmitting) return;

    // Clear previous errors
    form.querySelectorAll('.field-error').forEach(el => {
      el.textContent = '';
    });
    form.querySelectorAll('.error').forEach(el => {
      el.classList.remove('error');
    });
    statusEl.className = 'contact-status';
    statusEl.textContent = '';

    // Gather form data
    const formData = {
      name: form.querySelector('[name="name"]')?.value?.trim() || '',
      email: form.querySelector('[name="email"]')?.value?.trim() || '',
      subject: form.querySelector('[name="subject"]')?.value?.trim() || '',
      message: form.querySelector('[name="message"]')?.value?.trim() || '',
      honeypot: form.querySelector('[name="bot-field"]')?.value || '',
    };

    // Client-side validation
    let hasErrors = false;

    if (!formData.name || formData.name.length < 2) {
      setFieldError('name', 'Please enter your name (at least 2 characters).');
      hasErrors = true;
    }

    if (!formData.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      setFieldError('email', 'Please enter a valid email address.');
      hasErrors = true;
    }

    if (!formData.message || formData.message.length < 10) {
      setFieldError('message', 'Please write a message (at least 10 characters).');
      hasErrors = true;
    }

    if (hasErrors) {
      statusEl.className = 'contact-status error';
      statusEl.textContent = 'Please fix the errors above.';
      return;
    }

    // Duplicate submission check
    const hash = hashSubmission(formData);
    if (hash === lastSubmissionHash) {
      statusEl.className = 'contact-status error';
      statusEl.textContent = 'You already sent this exact message. Please modify it or wait for a response.';
      return;
    }

    // Start loading
    isSubmitting = true;
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.querySelector('.btn-label').textContent = 'Sending…';
      submitBtn.classList.add('btn--loading');
    }

    try {
      const res = await fetch('/.netlify/functions/send-message', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });

      const data = await res.json();

      if (res.ok && data.success) {
        lastSubmissionHash = hash;
        statusEl.className = 'contact-status success';
        statusEl.innerHTML = `
          <span class="contact-success-icon" aria-hidden="true">✓</span>
          ${data.message || contact.successMessage}
        `;
        form.reset();
        // Success animation
        statusEl.classList.add('contact-status--animate');
      } else {
        throw new Error(data.error || 'Submission failed');
      }
    } catch (err) {
      statusEl.className = 'contact-status error';
      statusEl.textContent = err.message || contact.errorMessage;
    } finally {
      isSubmitting = false;
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.querySelector('.btn-label').textContent = contact.submitLabel;
        submitBtn.classList.remove('btn--loading');
      }
    }
  });
}

// ── Helper: set field error ─────────────────────────────────
function setFieldError(fieldName, message) {
  const input = document.querySelector(`[name="${fieldName}"]`);
  const errorEl = document.getElementById(`error-${fieldName}`);
  if (input) input.classList.add('error');
  if (errorEl) errorEl.textContent = message;
}
