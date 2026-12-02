// Become a Runner application form. Writes one row to the runner_applications table
// (insert-only for the public; only the owner can read or approve applications).
(function () {
  var SUPABASE_URL = "https://husfnbzhgudmrrmhjqqc.supabase.co";
  var SUPABASE_ANON_KEY = "sb_publishable_JsyLHn2vc3AMCGFjAq_xKw_B4-IcVDv";
  var form = document.getElementById("runnerForm");
  if (!form) return;
  var statusEl = form.querySelector(".form-status");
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
      if (!val(required[i][0])) { var f = form.elements[required[i][0]]; flag(f.closest(".field")); return fail("Please add " + required[i][1] + ".", f); }
    }
    if (isNaN(age) || age < 18 || age > 99) { flag(form.elements.age.closest(".field")); return fail("Runners must be 18 or older. Please enter your age.", form.elements.age); }
    if (email.indexOf("@") < 1 || email.indexOf(".") < 0) { flag(form.elements.email.closest(".field")); return fail("Please check your email address.", form.elements.email); }
    if (val("phone").replace(/\D/g, "").length < 7) { flag(form.elements.phone.closest(".field")); return fail("Please check your phone number.", form.elements.phone); }
    var groups = [["work_area", "radio", "whether you want local jobs only"], ["services", "check", "at least one thing you can do"],
                  ["transport", "check", "how you get around"], ["drivers_license", "radio", "whether you have a driver's license"],
                  ["availability", "check", "when you are usually free"]];
    for (var j = 0; j < groups.length; j++) {
      var g = groups[j], ok = g[1] === "radio" ? radio(g[0]) : checked(g[0]).length;
      if (!ok) { var first = form.querySelector('input[name="' + g[0] + '"]'); flag(first.closest(".rf-group")); return fail("Please choose " + g[2] + ".", first); }
    }
    var consents = ["consent_18", "consent_terms", "consent_contact"];
    for (var k = 0; k < consents.length; k++) {
      if (!form.elements[consents[k]].checked) { flag(form.elements[consents[k]].closest(".rf-group")); return fail("Please check all three boxes at the bottom.", form.elements[consents[k]]); }
    }

    var payload = {
      full_name: val("full_name"), age: age, email: email, phone: val("phone"),
      country: val("country") || "United States", city: val("city"), state: val("state"), zip: val("zip") || null,
      work_area: radio("work_area"), services: checked("services"), transport: checked("transport"),
      drivers_license: radio("drivers_license"), availability: checked("availability"),
      languages: val("languages") || null, about: val("about") || null, heard_from: val("heard_from") || null,
      consent_18: true, consent_terms: true, consent_contact: true,
      source_page: window.location.pathname.split("/").pop() || "become-a-runner.html"
    };

    btn.disabled = true; btn.textContent = "Sending...";
    statusEl.textContent = ""; statusEl.className = "form-status";
    fetch(SUPABASE_URL + "/rest/v1/runner_applications", {
      method: "POST",
      headers: { "apikey": SUPABASE_ANON_KEY, "Authorization": "Bearer " + SUPABASE_ANON_KEY, "Content-Type": "application/json", "Prefer": "return=minimal" },
      body: JSON.stringify(payload)
    }).then(function (res) {
      if (!res.ok) throw new Error("status " + res.status);
      form.reset();
      statusEl.textContent = "Application received. Thank you! We review every application by hand and will contact you if you are approved.";
      statusEl.className = "form-status ok";
      btn.textContent = "Sent";
      if (statusEl.scrollIntoView) statusEl.scrollIntoView({ behavior: "smooth", block: "center" });
    }).catch(function () {
      statusEl.textContent = "Something went wrong sending your application. Please try again, or email anyrunlogistics@gmail.com.";
      statusEl.className = "form-status err";
      btn.disabled = false; btn.textContent = "Send My Application";
    });
  });
})();
