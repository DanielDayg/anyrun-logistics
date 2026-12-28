// Become a Runner application form. Writes one row to the runner_applications table
// (insert-only for the public; only the owner can read or approve applications).
(function () {
  var SUPABASE_URL = "https://husfnbzhgudmrrmhjqqc.supabase.co";
  var SUPABASE_ANON_KEY = "sb_publishable_JsyLHn2vc3AMCGFjAq_xKw_B4-IcVDv";
  var form = document.getElementById("runnerForm");
  if (!form) return;
  var statusEl = form.querySelector(".form-status");
  var ES = (document.documentElement.lang || "").indexOf("es") === 0;
  var M = ES ? {
    add: "Por favor agregue ", need: { full_name: "su nombre completo", age: "su edad", email: "su correo", phone: "su teléfono", city: "su ciudad", state: "su estado o provincia" },
    age: "Debe tener 18 años o más. Escriba su edad.", email: "Revise su correo electrónico.", phone: "Revise su número de teléfono.",
    choose: "Por favor elija ", groups: { work_area: "si quiere solo trabajos locales", services: "al menos una cosa que puede hacer", transport: "cómo se transporta", drivers_license: "si tiene licencia de manejo", availability: "cuándo tiene tiempo libre" },
    boxes: "Por favor marque las dos casillas obligatorias de abajo.", sending: "Enviando...", sent: "Enviado", send: "Enviar mi solicitud",
    ok: "Recibimos su solicitud. ¡Gracias! Revisamos cada solicitud a mano y le contactaremos si es aprobado.",
    err: "Hubo un problema al enviar su solicitud. Intente de nuevo o escriba a anyrunlogistics@gmail.com."
  } : null;
  // prefill city and state from links like become-a-runner.html?city=Phoenix&state=AZ
  try {
    var q = new URLSearchParams(window.location.search);
    ["city", "state"].forEach(function (k) { var v = q.get(k), el = form.elements[k]; if (v && el && !el.value) el.value = v.slice(0, 100); });
    var cv = q.get("country"), cs = form.elements["country"];
    if (cv && cs && cs.options) { [].forEach.call(cs.options, function (o) { if ((o.value || o.text) === cv) cs.value = o.value || o.text; }); }
  } catch (e) {}
  var btn = form.querySelector('button[type="submit"]');

  function val(name) { var el = form.elements[name]; return el && el.value ? el.value.trim() : ""; }
  function checked(name) { return [].slice.call(form.querySelectorAll('input[name="' + name + '"]:checked')).map(function (i) { return i.value; }); }
  function radio(name) { var c = form.querySelector('input[name="' + name + '"]:checked'); return c ? c.value : ""; }
  function flag(el) { if (el) { el.classList.add("rf-missing"); } }
  function fail(msg, el) {
    statusEl.textContent = msg; statusEl.className = "form-status err";
    if (el && el.scrollIntoView) { el.scrollIntoView({ behavior: "smooth", block: "center" }); if (el.focus) el.focus({ preventScroll: true }); }
  }

  form.addEventListener("change", function (e) {
    var g = e.target.closest(".rf-group, .field"); if (g) g.classList.remove("rf-missing");
  });

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    [].forEach.call(form.querySelectorAll(".rf-missing"), function (x) { x.classList.remove("rf-missing"); });
    var age = parseInt(val("age"), 10);
    var email = val("email");
    var required = [["full_name", "your full name"], ["age", "your age"], ["email", "your email"], ["phone", "your phone number"], ["city", "your city"], ["state", "your state or province"]];
    for (var i = 0; i < required.length; i++) {
      if (!val(required[i][0])) { var f = form.elements[required[i][0]]; flag(f.closest(".field")); return fail(M ? M.add + M.need[required[i][0]] + "." : "Please add " + required[i][1] + ".", f); }
    }
    if (isNaN(age) || age < 18 || age > 99) { flag(form.elements.age.closest(".field")); return fail(M ? M.age : "Runners must be 18 or older. Please enter your age.", form.elements.age); }
    if (email.indexOf("@") < 1 || email.indexOf(".") < 0) { flag(form.elements.email.closest(".field")); return fail(M ? M.email : "Please check your email address.", form.elements.email); }
    if (val("phone").replace(/\D/g, "").length < 7) { flag(form.elements.phone.closest(".field")); return fail(M ? M.phone : "Please check your phone number.", form.elements.phone); }
    var groups = [["work_area", "radio", "whether you want local jobs only"], ["services", "check", "at least one thing you can do"],
                  ["transport", "check", "how you get around"], ["drivers_license", "radio", "whether you have a driver's license"],
                  ["availability", "check", "when you are usually free"]];
    for (var j = 0; j < groups.length; j++) {
      var g = groups[j], ok = g[1] === "radio" ? radio(g[0]) : checked(g[0]).length;
      if (!ok) { var first = form.querySelector('input[name="' + g[0] + '"]'); flag(first.closest(".rf-group")); return fail(M ? M.choose + M.groups[g[0]] + "." : "Please choose " + g[2] + ".", first); }
    }
    var consents = ["consent_18", "consent_terms"];
    for (var k = 0; k < consents.length; k++) {
      if (!form.elements[consents[k]].checked) { flag(form.elements[consents[k]].closest(".rf-group")); return fail(M ? M.boxes : "Please check the two required boxes at the bottom.", form.elements[consents[k]]); }
    }

    var payload = {
      full_name: val("full_name"), age: age, email: email, phone: val("phone"),
      country: val("country") || "United States", city: val("city"), state: val("state"), zip: val("zip") || null,
      work_area: radio("work_area"), services: checked("services"), transport: checked("transport"),
      drivers_license: radio("drivers_license"), availability: checked("availability"),
      languages: val("languages") || null, about: val("about") || null, heard_from: val("heard_from") || null,
      consent_18: true, consent_terms: true, consent_contact: !!(form.elements.consent_contact && form.elements.consent_contact.checked), terms_version: "2026-12-12",
      source_page: window.location.pathname.split("/").pop() || "become-a-runner.html"
    };

    btn.disabled = true; btn.textContent = M ? M.sending : "Sending...";
    statusEl.textContent = ""; statusEl.className = "form-status";
    fetch(SUPABASE_URL + "/rest/v1/runner_applications", {
      method: "POST",
      headers: { "apikey": SUPABASE_ANON_KEY, "Authorization": "Bearer " + SUPABASE_ANON_KEY, "Content-Type": "application/json", "Prefer": "return=minimal" },
      body: JSON.stringify(payload)
    }).then(function (res) {
      if (!res.ok) throw new Error("status " + res.status);
      form.reset();
      statusEl.textContent = M ? M.ok : "Application received. Thank you! We review every application by hand and will contact you if you are approved.";
      statusEl.className = "form-status ok";
      btn.textContent = M ? M.sent : "Sent";
      if (statusEl.scrollIntoView) statusEl.scrollIntoView({ behavior: "smooth", block: "center" });
    }).catch(function () {
      statusEl.textContent = M ? M.err : "Something went wrong sending your application. Please try again, or email anyrunlogistics@gmail.com.";
      statusEl.className = "form-status err";
      btn.disabled = false; btn.textContent = M ? M.send : "Send My Application";
    });
  });
})();
