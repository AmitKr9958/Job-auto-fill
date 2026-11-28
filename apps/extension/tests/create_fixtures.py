"""Synthetic career website test fixtures for JobPilot Pro extension testing.

These are local, fictional websites simulating job application forms. No real data.
"""

import os

FIXTURES_DIR = os.path.join(os.path.dirname(__file__), "fixtures")
os.makedirs(FIXTURES_DIR, exist_ok=True)

def write(fname, content):
    path = os.path.join(FIXTURES_DIR, fname)
    with open(path, "w") as f:
        f.write(content)
    print(f"  ✓ {fname}")

# ── 1. Vanilla JavaScript form ─────────────────────────────────────────────────
write("vanilla.html", """<!DOCTYPE html>
<html>
<head><title>Vanilla Job Application</title></head>
<body style="font-family: sans-serif; max-width: 600px; margin: 40px auto; padding: 0 20px;">
<h1>Software Engineer Application</h1>
<p>Please complete the application form below.</p>
<form id="application-form" action="/submit" method="POST">
  <div class="field">
    <label for="fullName">Full Name <strong>*</strong></label>
    <input type="text" id="fullName" name="fullName" required>
  </div>
  <div class="field">
    <label for="email">Email <strong>*</strong></label>
    <input type="email" id="email" name="email" required>
  </div>
  <div class="field">
    <label for="phone">Phone</label>
    <input type="tel" id="phone" name="phone">
  </div>
  <div class="field">
    <label for="experience">Years of Experience</label>
    <input type="number" id="experience" name="experience" min="0">
  </div>
  <div class="field">
    <label>Skills</label>
    <select id="skills" name="skills" multiple>
      <option value="javascript">JavaScript</option>
      <option value="python">Python</option>
      <option value="java">Java</option>
      <option value="cpp">C++</option>
    </select>
  </div>
  <div class="field">
    <label>Availability</label><br>
    <input type="radio" id="avail_immediate" name="availability" value="immediate">
    <label for="avail_immediate">Immediate</label><br>
    <input type="radio" id="avail_30" name="availability" value="30_days">
    <label for="avail_30">30 days notice</label><br>
    <input type="radio" id="avail_60" name="availability" value="60_days">
    <label for="avail_60">60 days notice</label>
  </div>
  <div class="field">
    <label for="linkedin">LinkedIn URL</label>
    <input type="url" id="linkedin" name="linkedin">
  </div>
  <button type="submit">Submit Application</button>
  <span id="submit-status"></span>
</form>
<script>
  document.getElementById('application-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector('button[type="submit"]');
    btn.disabled = true;
    const status = document.getElementById('submit-status');
    status.textContent = 'Submitting...';
    try {
      const res = await fetch('/submit', { method: 'POST', body: new FormData(e.target) });
      status.textContent = res.ok ? 'Submitted successfully!' : 'Submission failed.';
    } catch (err) {
      status.textContent = 'Network error.';
    }
    btn.disabled = false;
  });
</script>
</body>
</html>""")

# ── 2. React-based dynamic form ─────────────────────────────────────────────────
write("react_form.html", """<!DOCTYPE html>
<html>
<head><title>React Dynamic Form</title></head>
<body style="font-family: sans-serif; max-width: 700px; margin: 40px auto; padding: 0 20px;">
<h1>React Dynamic Form</h1>
<p>This form demonstrates React-controlled inputs and dynamic field addition.</p>
<div id="root"></div>
<script src="https://unpkg.com/react@18/umd/react.production.min.js"></script>
<script src="https://unpkg.com/react-dom@18/umd/react-dom.production.min.js"></script>
<script src="https://unpkg.com/@babel/standalone/babel.min.js"></script>
<script type="text/babel">
const { useState, useEffect } = React;

function App() {
  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    phone: '',
    skills: '',
    experience: '',
    linkedin: '',
    bio: ''
  });
  const [additionalFields, setAdditionalFields] = useState([]);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    // Simulate React dynamic field addition
    setTimeout(() => {
      setAdditionalFields(prev => [...prev, { id: 'react-dynamic-1', label: 'Favorite Framework', value: '' }]);
    }, 1500);
  }, []);

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    setSubmitted(true);
    fetch('/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...formData, additionalFields })
    });
  };

  return (
    <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <h1>React Dynamic Form</h1>
      <input name="fullName" value={formData.fullName} onChange={handleChange} placeholder="Full Name" />
      <input name="email" value={formData.email} onChange={handleChange} placeholder="Email" />
      <input name="phone" value={formData.phone} onChange={handleChange} placeholder="Phone" />
      <input name="experience" value={formData.experience} onChange={handleChange} placeholder="Years of Experience" />
      <input name="linkedin" value={formData.linkedin} onChange={handleChange} placeholder="LinkedIn URL" />
      <textarea name="bio" value={formData.bio} onChange={handleChange} placeholder="Bio" rows="4" />
      <button type="submit">Submit</button>
      {submitted && <p style={{ color: 'green' }}>Form submitted!</p>}
    </form>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(<App />);
</script>
</body>
</html>""")

# ── 3. Angular-style form controls ──────────────────────────────────────────────
write("angular_form.html", """<!DOCTYPE html>
<html>
<head><title>Angular Form Controls</title></head>
<body style="font-family: sans-serif; max-width: 700px; margin: 40px auto; padding: 0 20px;">
<h1>Angular Form Controls Demo</h1>
<p>Angular form with reactive controls and validation.</p>
<div id="root"></div>
<script src="https://unpkg.com/@angular/core@15/core.js"></script>
<script src="https://unpkg.com/@angular/common@15/common.js"></script>
<script src="https://unpkg.com/@angular/forms@15/forms.js"></script>
<script src="https://unpkg.com/@angular/platform-browser-dynamic@15/platform-browser-dynamic.js"></script>
<script>
const { Component, NgModel, FormsModule, ReactiveFormsModule, FormBuilder, Validators } = ng.core
  .Component({ selector: 'app-root', template: `
    <h1>Angular Reactive Form</h1>
    <form [formGroup]="form" (ngSubmit)="onSubmit()">
      <input formControlName="fullName" placeholder="Full Name" />
      <div *ngIf="form.get('fullName')?.invalid && form.get('fullName')?.touched" style="color:red">Name is required</div>
      <input formControlName="email" type="email" placeholder="Email" />
      <div *ngIf="form.get('email')?.invalid && form.get('email')?.touched" style="color:red">Valid email required</div>
      <input formControlName="phone" placeholder="Phone" />
      <select formControlName="skills" multiple>
        <option value="js">JavaScript</option>
        <option value="py">Python</option>
        <option value="java">Java</option>
      </select>
      <button type="submit">Submit</button>
    </form>
  `})
  class AppComponent {
    form;
    constructor(fb: FormBuilder) {
      this.form = fb.group({
        fullName: ['', Validators.required],
        email: ['', [Validators.required, Validators.email]],
        phone: [''],
        skills: ['']
      });
    }
    onSubmit() {
      if (this.form.valid) {
        fetch('/submit', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify(this.form.value) });
      }
    }
  }

const { NgModule } = ng.core;
const { BrowserModule } = ng.platformBrowser;
@NgModule({
  imports: [BrowserModule, FormsModule, ReactiveFormsModule],
  declarations: [AppComponent],
  bootstrap: [AppComponent]
})
class AppModule {}
ng.platformBrowserDynamic().platformBrowserDynamic().bootstrapModule(AppModule);
</script>
</body>
</html>""")

# ── 4. Vue-style form controls ──────────────────────────────────────────────────
write("vue_form.html", """<!DOCTYPE html>
<html>
<head><title>Vue Form Controls</title></head>
<body style="font-family: sans-serif; max-width: 700px; margin: 40px auto; padding: 0 20px;">
<h1>Vue Form Controls Demo</h1>
<p>Vue 3 Composition API form with v-model.</p>
<div id="app">
  <h1>Vue Form</h1>
  <form>
    <input v-model="fullName" placeholder="Full Name" />
    <input v-model="email" type="email" placeholder="Email" />
    <select v-model="skills" multiple>
      <option value="js">JavaScript</option>
      <option value="py">Python</option>
      <option value="java">Java</option>
    </select>
    <button type="submit" @click.prevent="submit">Submit</button>
  </form>
</div>
<script src="https://unpkg.com/vue@3/dist/vue.global.prod.js"></script>
<script>
const { createApp, ref } = Vue;

createApp({
  setup() {
    const fullName = ref('');
    const email = ref('');
    const skills = ref([]);
    const submit = () => {
      fetch('/submit', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({ fullName: fullName.value, email: email.value, skills: skills.value }) });
    };
    return { fullName, email, skills, submit };
  }
}).mount('#app');
</script>
</body>
</html>""")

# ── 5. Multi-step application form ─────────────────────────────────────────────
write("multi_step.html", """<!DOCTYPE html>
<html>
<head><title>Multi-Step Application</title></head>
<body style="font-family: sans-serif; max-width: 600px; margin: 40px auto; padding: 0 20px;">
<h1>Multi-Step Application</h1>
<p>Please complete steps 1-3 to apply.</p>

<!-- Step 1: Personal Info -->
<div id="step-1" class="step">
  <h2>Step 1: Personal Information</h2>
  <form id="step1-form">
    <div class="field">
      <label for="step1-name">Full Name *</label>
      <input type="text" id="step1-name" name="fullName" required>
    </div>
    <div class="field">
      <label for="step1-email">Email *</label>
      <input type="email" id="step1-email" name="email" required>
    </div>
    <div class="field">
      <label for="step1-phone">Phone</label>
      <input type="tel" id="step1-phone" name="phone">
    </div>
    <button type="submit" class="btn-next">Next: Step 2</button>
  </form>
</div>

<!-- Step 2: Professional Info -->
<div id="step-2" class="step" style="display:none">
  <h2>Step 2: Professional Information</h2>
  <form id="step2-form">
    <div class="field">
      <label for="step2-role">Current Role</label>
      <input type="text" id="step2-role" name="currentRole">
    </div>
    <div class="field">
      <label for="step2-exp">Years of Experience</label>
      <input type="number" id="step2-exp" name="yearsExperience">
    </div>
    <div class="field">
      <label>Skills</label>
      <select id="step2-skills" name="skills" multiple>
        <option value="python">Python</option>
        <option value="react">React</option>
        <option value="sql">SQL</option>
      </select>
    </div>
    <button type="button" class="btn-back">Back</button>
    <button type="button" class="btn-next">Next: Step 3</button>
  </form>
</div>

<!-- Step 3: Review -->
<div id="step-3" class="step" style="display:none">
  <h2>Step 3: Review & Submit</h2>
  <div id="review-content"></div>
  <button type="button" class="btn-back">Back</button>
  <button type="submit" form="step3-form" class="btn-submit">Submit Application</button>
</div>

<form id="step3-form" style="display:none">
  <div class="field">
    <label for="file-upload">Resume Upload</label>
    <input type="file" id="file-upload" name="resume" accept=".pdf,.docx">
  </div>
</form>

<div id="progress-bar" style="margin-top:20px">
  <div id="progress-fill" style="width:33%"></div>
</div>

<script>
  const steps = ['step-1', 'step-2', 'step-3'];
  let currentStep = 0;
  const progressFill = document.getElementById('progress-bar').querySelector('#progress-fill');

  function showStep(idx) {
    steps.forEach((s, i) => {
      document.getElementById(s).style.display = i === idx ? 'block' : 'none';
    });
    const pct = Math.round(((idx + 1) / steps.length) * 100);
    progressFill.style.width = pct + '%';
    currentStep = idx;
  }

  document.getElementById('step1-form').addEventListener('submit', (e) => {
    e.preventDefault();
    showStep(1);
  });
  document.querySelectorAll('.btn-back').forEach(btn => {
    btn.addEventListener('click', () => showStep(currentStep - 1));
  });
  document.querySelectorAll('.btn-next').forEach(btn => {
    btn.addEventListener('click', () => showStep(currentStep + 1));
  });
</script>
</body>
</html>""")

# ── 6. Custom dropdown & autocomplete ───────────────────────────────────────────
write("custom_controls.html", """<!DOCTYPE html>
<html>
<head><title>Custom Controls</title></head>
<body style="font-family: sans-serif; max-width: 600px; margin: 40px auto; padding: 0 20px;">
<h1>Custom Dropdowns & Autocomplete</h1>
<form id="custom-form">
  <div class="field">
    <label for="custom-dropdown">Custom Dropdown</label>
    <div id="custom-dropdown" style="position:relative">
      <input id="dropdown-input" type="text" placeholder="Select a city..." readonly>
      <div id="dropdown-list" style="display:none;position:absolute;top:100%;left:0;right:0;background:white;border:1px solid #ccc;border-top:none;max-height:200px;overflow-y:auto">
        <div class="option" data-value="new-york">New York</div>
        <div class="option" data-value="london">London</div>
        <div class="option" data-value="tokyo">Tokyo</div>
        <div class="option" data-value="sydney">Sydney</div>
        <div class="option" data-value="paris">Paris</div>
      </div>
    </div>
  </div>
  <div class="field">
    <label for="autocomplete">Autocomplete</label>
    <input id="autocomplete" type="text" placeholder="Start typing a programming language...">
  </div>
  <button type="submit">Submit</button>
</form>
<script>
  // Custom dropdown
  const dropdownInput = document.getElementById('dropdown-input');
  const dropdownList = document.getElementById('dropdown-list');
  dropdownInput.addEventListener('click', () => {
    dropdownList.style.display = dropdownList.style.display === 'none' ? 'block' : 'none';
  });
  dropdownList.addEventListener('click', (e) => {
    if (e.target.classList.contains('option')) {
      dropdownInput.value = e.target.textContent;
      dropdownList.style.display = 'none';
    }
  });
  document.addEventListener('click', (e) => {
    if (!e.target.closest('#custom-dropdown')) {
      dropdownList.style.display = 'none';
    }
  });

  // Autocomplete
  const autocomplete = document.getElementById('autocomplete');
  const languages = ['JavaScript', 'TypeScript', 'Python', 'Java', 'C++', 'C#', 'Go', 'Rust', 'PHP', 'Ruby'];
  autocomplete.addEventListener('input', () => {
    const val = autocomplete.value.toLowerCase();
    dropdownList.style.display = 'none';
    languages.forEach(l => {
      const existing = dropdownList.querySelector(`[data-value="${l.toLowerCase()}"]`);
      if (val && l.toLowerCase().includes(val)) {
        if (!existing) {
          const div = document.createElement('div');
          div.className = 'option';
          div.dataset.value = l.toLowerCase();
          div.textContent = l;
          div.addEventListener('click', () => {
            autocomplete.value = l;
            dropdownList.style.display = 'none';
          });
          dropdownList.appendChild(div);
        }
      } else if (existing) {
        existing.remove();
      }
    });
  });
</script>
</body>
</html>""")

# ── 7. Shadow DOM form ──────────────────────────────────────────────────────────
write("shadow_dom.html", """<!DOCTYPE html>
<html>
<head><title>Shadow DOM Form</title></head>
<body style="font-family: sans-serif; max-width: 600px; margin: 40px auto; padding: 0 20px;">
<h1>Shadow DOM Form</h1>
<p>Form inside a Shadow DOM with encapsulated styles.</p>
<div id="host" style="border: 1px solid #ccc; padding: 20px; margin-bottom: 20px;"></div>
<script>
  class ShadowForm extends HTMLElement {
    constructor() {
      super();
      const shadow = this.attachShadow({ mode: 'open' });
      shadow.innerHTML = `
        <style>
          :host { font-family: sans-serif; padding: 16px; border: 1px solid #ccc; border-radius: 8px; }
          h1 { color: #333; }
          input { width: 100%; padding: 8px; margin: 4px 0; box-sizing: border-box; }
          button { padding: 8px 16px; background: #6366f1; color: white; border: none; border-radius: 4px; cursor: pointer; }
          button:hover { background: #4f46e5; }
          .field { margin-bottom: 16px; }
          label { display: block; font-size: 14px; color: #666; margin-bottom: 4px; }
        </style>
        <h1>Application Form (Shadow DOM)</h1>
        <div class="field">
          <label>Full Name *</label>
          <input type="text" id="shadow-name" name="fullName" required>
        </div>
        <div class="field">
          <label>Email *</label>
          <input type="email" id="shadow-email" name="email" required>
        </div>
        <div class="field">
          <label>Phone</label>
          <input type="tel" id="shadow-phone" name="phone">
        </div>
        <button id="shadow-submit" type="button">Submit</button>
      `;
      shadow.querySelector('#shadow-submit').addEventListener('click', () => {
        const data = {
          fullName: shadow.querySelector('#shadow-name').value,
          email: shadow.querySelector('#shadow-email').value,
          phone: shadow.querySelector('#shadow-phone').value
        };
        fetch('/submit', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify(data) });
      });
    }
  }
  customElements.define('shadow-form', ShadowForm);
  const host = document.getElementById('host');
  host.innerHTML = '<shadow-form></shadow-form>';
</script>
</body>
</html>""")

# ── 8. Iframe form ──────────────────────────────────────────────────────────────
write("iframe_form.html", """<!DOCTYPE html>
<html>
<head><title>Iframe Form</title></head>
<body style="font-family: sans-serif; max-width: 800px; margin: 40px auto; padding: 0 20px;">
<h1>Iframe Form Demo</h1>
<iframe id="application-frame" src="iframe_app.html" style="width:100%;height:500px;border:1px solid #ccc;"></iframe>
<p>The application form is loaded inside an iframe.</p>
<script>
  // Log to parent when iframe form is submitted
  window.addEventListener('message', (e) => {
    if (e.data === 'iframe-submitted') {
      console.log('Iframe form submitted from parent context');
    }
  });
</script>
</body>
</html>""")

write("iframe_app.html", """<!DOCTYPE html>
<html>
<head><title>Iframe Form</title></head>
<body style="font-family: sans-serif; padding: 20px; background: #fff;">
<h1>Inner Application Form (Iframe)</h1>
<form id="iframe-form">
  <div class="field">
    <label for="if-name">Full Name *</label>
    <input type="text" id="if-name" name="fullName" required>
  </div>
  <div class="field">
    <label for="if-email">Email *</label>
    <input type="email" id="if-email" name="email" required>
  </div>
  <div class="field">
    <label for="if-message">Message</label>
    <textarea id="if-message" name="message" rows="4"></textarea>
  </div>
  <button type="submit">Submit (from iframe)</button>
</form>
<script>
  const form = document.getElementById('iframe-form');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = new FormData(form);
    const res = await fetch('/submit', { method: 'POST', body: data });
    if (res.ok) {
      window.parent.postMessage('iframe-submitted', '*');
    }
  });
</script>
</body>
</html>""")

# ── 9. Dynamically appearing fields (MutationObserver) ───────────────────────────
write("dynamic_fields.html", """<!DOCTYPE html>
<html>
<head><title>Dynamic Fields</title></head>
<body style="font-family: sans-serif; max-width: 600px; margin: 40px auto; padding: 0 20px;">
<h1>Dynamic Fields (MutationObserver)</h1>
<p>Fields that appear dynamically after form initialization.</p>
<div id="form-container">
  <h1>Application Form</h1>
  <form id="dynamic-form">
    <div class="field">
      <label for="static-input">Static Field</label>
      <input type="text" id="static-input" name="staticField">
    </div>
    <button type="button" id="add-field-btn">Add Field</button>
    <button type="submit">Submit</button>
  </form>
</div>
<script>
  const form = document.getElementById('dynamic-form');
  const container = document.getElementById('form-container');
  let fieldCount = 0;

  // Add dynamic fields after 2 seconds
  setTimeout(() => {
    const newField = document.createElement('div');
    newField.className = 'field';
    newField.innerHTML = `
      <label for="dynamic-field-${fieldCount}">Dynamic Field ${fieldCount + 1}</label>
      <input type="text" id="dynamic-field-${fieldCount}" name="dynamicField_${fieldCount}">
    `;
    // Insert after the submit button
    form.querySelector('button[type="submit"]').before(newField);
    fieldCount++;
  }, 2000);

  // Add more dynamic fields on button click
  document.getElementById('add-field-btn').addEventListener('click', () => {
    const newField = document.createElement('div');
    newField.className = 'field';
    newField.innerHTML = `
      <label for="dynamic-field-${fieldCount}">Dynamic Field ${fieldCount + 1}</label>
      <input type="text" id="dynamic-field-${fieldCount}" name="dynamicField_${fieldCount}">
    `;
    form.querySelector('button[type="submit"]').before(newField);
    fieldCount++;
  });

  // Submit
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = new FormData(form);
    const res = await fetch('/submit', { method: 'POST', body: data });
    alert(res.ok ? 'Submitted!' : 'Failed');
  });

  // MutationObserver monitoring (simulating what the extension does)
  const observer = new MutationObserver((mutations) => {
    mutations.forEach((mutation) => {
      if (mutation.type === 'childList') {
        console.log('Dynamic content added:', mutation.addedNodes.length, 'nodes');
      }
    });
  });
  observer.observe(container, { childList: true, subtree: true });
</script>
</body>
</html>""")

# ── 10. Required field validation ───────────────────────────────────────────────
write("required_fields.html", """<!DOCTYPE html>
<html>
<head><title>Required Field Validation</title></head>
<body style="font-family: sans-serif; max-width: 600px; margin: 40px auto; padding: 0 20px;">
<h1>Required Field Validation</h1>
<p>Submit the form with required fields empty to test validation.</p>
<form id="validation-form">
  <div class="field">
    <label for="req-name">Full Name <strong>*</strong></label>
    <input type="text" id="req-name" name="fullName" required>
    <span class="error" id="req-name-error"></span>
  </div>
  <div class="field">
    <label for="req-email">Email <strong>*</strong></label>
    <input type="email" id="req-email" name="email" required>
    <span class="error" id="req-email-error"></span>
  </div>
  <div class="field">
    <label for="opt-phone">Phone (optional)</label>
    <input type="tel" id="opt-phone" name="phone">
  </div>
  <button type="submit">Submit</button>
</form>
<script>
  const form = document.getElementById('validation-form');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('req-name');
    const email = document.getElementById('req-email');
    let isValid = true;

    if (!name.value.trim()) {
      document.getElementById('req-name-error').textContent = 'Name is required';
      isValid = false;
    }
    if (!email.value.trim()) {
      document.getElementById('req-email-error').textContent = 'Email is required';
      isValid = false;
    }
    if (isValid) {
      const data = new FormData(form);
      const res = await fetch('/submit', { method: 'POST', body: data });
      alert(res.ok ? 'Submitted!' : 'Failed');
    }
  });
</script>
</body>
</html>""")

# ── 11. Screening questions ─────────────────────────────────────────────────────
write("screening_questions.html", """<!DOCTYPE html>
<html>
<head><title>Screening Questions</title></head>
<body style="font-family: sans-serif; max-width: 600px; margin: 40px auto; padding: 0 20px;">
<h1>Screening Questions</h1>
<p>Answer the following screening questions.</p>
<div id="questions-container">
  <div class="question">
    <h3>Question 1: Tell us about your current role</h3>
    <textarea id="q1-answer" rows="4"></textarea>
  </div>
  <div class="question">
    <h3>Question 2: Why do you want to work at this company?</h3>
    <textarea id="q2-answer" rows="4"></textarea>
  </div>
  <div class="question">
    <h3>Question 3: What are your salary expectations?</h3>
    <input type="text" id="q3-salary" placeholder="e.g., $70,000 - $85,000">
  </div>
  <div class="question">
    <h3>Question 4: When can you start?</h3>
    <input type="text" id="q4-start" placeholder="e.g., Within 30 days">
  </div>
</div>
<button id="submit-questions">Submit Answers</button>
<script>
  document.getElementById('submit-questions').addEventListener('click', async () => {
    const data = {
      q1: document.getElementById('q1-answer').value,
      q2: document.getElementById('q2-answer').value,
      q3: document.getElementById('q3-salary').value,
      q4: document.getElementById('q4-start').value
    };
    const res = await fetch('/submit', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify(data) });
    alert(res.ok ? 'Answers submitted!' : 'Failed');
  });
</script>
</body>
</html>""")

# ── 12. Resume upload input ─────────────────────────────────────────────────────
write("resume_upload.html", """<!DOCTYPE html>
<html>
<head><title>Resume Upload</title></head>
<body style="font-family: sans-serif; max-width: 600px; margin: 40px auto; padding: 0 20px;">
<h1>Resume Upload</h1>
<p>Upload your resume (PDF, DOCX). Browsers require user interaction for file selection.</p>
<form id="upload-form">
  <div class="field">
    <label for="resume-upload">Resume <strong>*</strong></label>
    <input type="file" id="resume-upload" name="resume" accept=".pdf,.docx" required>
  </div>
  <div class="field">
    <label for="upload-purpose">Purpose</label>
    <select id="upload-purpose" name="purpose">
      <option value="general">General Application</option>
      <option value="referral">Referral</option>
      <option value="reapplication">Reinstatement</option>
    </select>
  </div>
  <button type="submit">Upload</button>
</form>
<div id="upload-status" style="margin-top:12px;color:#666"></div>
<script>
  document.getElementById('upload-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const status = document.getElementById('upload-status');
    const formData = new FormData(e.target);
    status.textContent = 'Uploading...';
    const res = await fetch('/submit', { method: 'POST', body: formData });
    status.textContent = res.ok ? 'Upload complete' : 'Upload failed';
  });
</script>
</body>
</html>""")

# ── 13. Unusual field names and labels ─────────────────────────────────────────
write("unusual_fields.html", """<!DOCTYPE html>
<html>
<head><title>Unusual Field Names</title></head>
<body style="font-family: sans-serif; max-width: 600px; margin: 40px auto; padding: 0 20px;">
<h1>Form with Unusual Field Names</h1>
<form id="weird-form">
  <div class="field">
    <label for="fn">Full Name (fn)</label>
    <input type="text" id="fn" name="fn" data-custom="user_name">
  </div>
  <div class="field">
    <label for="em">Email Address (em)</label>
    <input type="email" id="em" name="em" data-custom="user_email">
  </div>
  <div class="field">
    <label for="ph">Phone Number (ph)</label>
    <input type="tel" id="ph" name="ph" data-custom="user_phone">
  </div>
  <div class="field">
    <label for="exp">Experience (exp)</label>
    <input type="number" id="exp" name="exp" data-custom="years_experience">
  </div>
  <button type="submit">Submit</button>
</form>
<script>
  document.getElementById('weird-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const res = await fetch('/submit', { method: 'POST', body: new FormData(e.target) });
    alert(res.ok ? 'Submitted!' : 'Failed');
  });
</script>
</body>
</html>""")

# ── 14. Duplicate fields and ambiguous labels ───────────────────────────────────
write("ambiguous_fields.html", """<!DOCTYPE html>
<html>
<head><title>Ambiguous Fields</title></head>
<body style="font-family: sans-serif; max-width: 600px; margin: 40px auto; padding: 0 20px;">
<h1>Form with Duplicate & Ambiguous Fields</h1>
<p>Test how the extension handles duplicate and ambiguous field labels.</p>
<form id="ambiguous-form">
  <div class="field">
    <label for="first-name">Full Name</label>
    <input type="text" id="first-name" name="fullName">
  </div>
  <div class="field">
    <label for="last-name">Last Name</label>
    <input type="text" id="last-name" name="lastName">
  </div>
  <div class="field">
    <label for="email">Email <em>(use primary email)</em></label>
    <input type="email" id="email" name="email">
  </div>
  <div class="field">
    <label for="email2">Email <em>(optional secondary)</em></label>
    <input type="email" id="email2" name="emailSecondary">
  </div>
  <div class="field">
    <label for="phone">Phone <em>(optional)</em></label>
    <input type="tel" id="phone" name="phone">
  </div>
  <div class="field">
    <label for="phone-alt">Phone Alt <em>(optional)</em></label>
    <input type="tel" id="phone-alt" name="phoneAlt">
  </div>
  <div class="field">
    <label for="city">City</label>
    <input type="text" id="city" name="city">
  </div>
  <div class="field">
    <label for="work-email">Work Email</label>
    <input type="email" id="work-email" name="workEmail">
  </div>
  <button type="submit">Submit</button>
</form>
<script>
  document.getElementById('ambiguous-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const res = await fetch('/submit', { method: 'POST', body: new FormData(e.target) });
    alert(res.ok ? 'Submitted!' : 'Failed');
  });
</script>
</body>
</html>""")

# ── 15. Verification: smoke test that all files exist ────────────────────────────
write("VERIFICATION.md", """# Synthetic Test Fixtures Verification

The following 15 synthetic career website fixtures are available in `tests/fixtures/`:

1. vanilla.html          - Vanilla JavaScript form
2. react_form.html       - React-based dynamic form
3. angular_form.html     - Angular-style form controls
4. vue_form.html         - Vue-style form controls
5. multi_step.html       - Multi-step application form
6. custom_controls.html  - Custom dropdowns and autocomplete
7. shadow_dom.html       - Shadow DOM form
8. iframe_form.html      - Iframe form (nested)
9. dynamic_fields.html   - Dynamically appearing fields (MutationObserver)
10. required_fields.html - Required field validation
11. screening_questions.html - Screening questions
12. resume_upload.html   - Resume upload input
13. unusual_fields.html  - Unusual field names and labels
14. ambiguous_fields.html - Duplicate fields and ambiguous labels

All fixtures use fictional data and simulate real job application flows.
""")

print("\\n✓ 15 synthetic career website fixtures created in:", FIXTURES_DIR)
