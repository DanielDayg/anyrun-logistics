"""Builds the public gig pages from the live gigs list. Run by .github/workflows/gig-pages.yml every 30 minutes
(and by hand: python3 _tools/build_gigs.py from the site folder). Python standard library only.

Makes:
  open-gig-<slug>.html       one page per open, approved gig (JobPosting structured data); deleted when the gig closes
  gigs-in-<city>-<st>.html   one page per town that has ever had an approved gig (kept forever)
  local-gigs.html            hub listing every gig town
  sitemap-gigs.xml           sitemap for all of the above
Then tells IndexNow (Bing, Yandex and others) which URLs changed.
Never shows customer names, phones, emails or private details: those are not in the public list at all."""
import datetime, html, json, os, re, subprocess, sys, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = "https://anyrunlogistics.com"
SB = "https://husfnbzhgudmrrmhjqqc.supabase.co"
INDEXNOW_KEY = "b4b322bccd1ecececf57059adb2ceab6"
TPL = open(os.path.join(ROOT, "_tools", "gig_shell.html"), encoding="utf-8").read()
STATE_NAMES = {"AL": "Alabama", "AK": "Alaska", "AZ": "Arizona", "AR": "Arkansas", "CA": "California", "CO": "Colorado", "CT": "Connecticut",
  "DE": "Delaware", "DC": "Washington DC", "FL": "Florida", "GA": "Georgia", "HI": "Hawaii", "ID": "Idaho", "IL": "Illinois", "IN": "Indiana",
  "IA": "Iowa", "KS": "Kansas", "KY": "Kentucky", "LA": "Louisiana", "ME": "Maine", "MD": "Maryland", "MA": "Massachusetts", "MI": "Michigan",
  "MN": "Minnesota", "MS": "Mississippi", "MO": "Missouri", "MT": "Montana", "NE": "Nebraska", "NV": "Nevada", "NH": "New Hampshire",
  "NJ": "New Jersey", "NM": "New Mexico", "NY": "New York", "NC": "North Carolina", "ND": "North Dakota", "OH": "Ohio", "OK": "Oklahoma",
  "OR": "Oregon", "PA": "Pennsylvania", "RI": "Rhode Island", "SC": "South Carolina", "SD": "South Dakota", "TN": "Tennessee", "TX": "Texas",
  "UT": "Utah", "VT": "Vermont", "VA": "Virginia", "WA": "Washington", "WV": "West Virginia", "WI": "Wisconsin", "WY": "Wyoming", "PR": "Puerto Rico"}

NAME_TO_ST = {v.lower(): k for k, v in STATE_NAMES.items()}
esc = lambda s: html.escape(str(s if s is not None else ""), quote=True)

def slugify(s, n=60):
    s = re.sub(r"[^a-z0-9]+", "-", str(s).lower()).strip("-")
    return s[:n].rstrip("-") or "gig"

def scrub(t):
    """Belt and braces: strip anything that looks like a phone, email or street address from public text."""
    t = str(t or "")
    t = re.sub(r"[\w.+-]+@[\w-]+\.[\w.]+", "[contact removed]", t)
    t = re.sub(r"\(?\b\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b", "[contact removed]", t)
    t = re.sub(r"\b\d{1,6}\s+(?:[A-Za-z0-9.]+\s){0,3}(?:St|Street|Ave|Avenue|Rd|Road|Dr|Drive|Ln|Lane|Blvd|Boulevard|Way|Ct|Court|Pl|Place|Pkwy|Parkway|Cir|Circle|Trl|Trail|Hwy|Highway)\b\.?",
               "[address removed]", t, flags=re.I)
    return t.strip()

def money(n):
    n = float(n or 0)
    return ("$%.2f" % n).replace(".00", "")

def no_dash(s):
    return s.replace("—", ", ").replace("–", "-")

def fetch_gigs():
    key = re.search(r"sb_publishable_[A-Za-z0-9_-]+", open(os.path.join(ROOT, "app.js"), encoding="utf-8").read()).group(0)
    req = urllib.request.Request(SB + "/rest/v1/rpc/public_gigs", data=b"{}", method="POST",
                                 headers={"apikey": key, "Authorization": "Bearer " + key, "Content-Type": "application/json"})
    return json.load(urllib.request.urlopen(req, timeout=30))

def tracked_files():
    try:
        out = subprocess.run(["git", "ls-files"], cwd=ROOT, capture_output=True, text=True, check=True).stdout
        return set(out.split("\n"))
    except Exception:
        return set(os.listdir(ROOT))

def page(slug, title, desc, crumb, main):
    s = TPL.replace("@@SLUG@@", slug).replace("@@TITLE@@", esc(title)).replace("@@DESC@@", esc(desc)).replace("@@CRUMB@@", esc(crumb))
    return no_dash(s.replace("@@MAIN@@", main))

def city_slug(city, st):
    return f"gigs-in-{slugify(city, 50)}-{st.lower()}.html"

def gig_title(g):
    return g["title"] if g["visibility"] == "public" and g.get("title") else f"Private gig: {g['category'] or 'Gig'}"

def gig_slug(g):
    base = slugify(g["title"] if g["visibility"] == "public" and g.get("title") else (g["category"] or "gig") + " private gig", 50)
    return f"open-gig-{base}-{slugify(g['city'], 30)}-{g['st'].lower()}-{g['id'][:6]}.html"

def errand_link(city, st, files):
    for cand in (f"errand-service-in-{slugify(city, 50)}-{st.lower()}.html", f"errand-service-in-{slugify(city, 50)}.html"):
        if cand in files:
            return cand
    return None

def gig_card(g):
    if g["visibility"] == "private":
        return (f'<div class="gq-lock"><strong>Private gig: {esc(g["category"] or "Gig")}</strong><br>{esc(g["city"])}, {esc(g["st"])} &middot; Being assigned. '
                f'Our team is assigning this one to an approved runner in the area. <a href="{gig_slug(g)}">More</a></div>')
    pay = f' &middot; <span class="gq-pay">{money(g["pay"])}</span>' if g.get("pay") else ""
    return (f'<div class="gq-card"><h3><a href="{gig_slug(g)}">{esc(g["title"])}</a></h3>'
            f'<p class="gq-meta">{esc(g["city"])}, {esc(g["st"])} &middot; {esc(g["when_text"])}{pay}</p></div>')

def build_gig_page(g, files):
    city, st = g["city"], g["st"]
    title = gig_title(g)
    details = scrub(g.get("details")) if g["visibility"] == "public" else ""
    pay_txt = money(g["pay"]) if g["visibility"] == "public" and g.get("pay") else ""
    meta = f"{esc(city)}, {esc(st)} &middot; {esc(g['when_text'])}" + (f' &middot; <span class="gq-pay">Pays {pay_txt}</span>' if pay_txt else "")
    body_txt = (details or f"A {g['category'] or 'local'} gig in {city}, {st}. Details are shared with the runner we pick.")
    desc_plain = no_dash(f"{title} in {city}, {st}. {g['when_text']}." + (f" Pays {pay_txt}." if pay_txt else "") + " Reviewed by our team and assigned to an approved AnyRun runner nearby.")[:300]
    posted = (g.get("approved_at") or "")[:10] or datetime.date.today().isoformat()
    valid = (datetime.date.fromisoformat(posted) + datetime.timedelta(days=45)).isoformat()
    desc_html = f"<p>{esc(body_txt)}</p><p>When: {esc(g['when_text'])}.</p>" + (f"<p>Pay: {pay_txt} for the gig.</p>" if pay_txt else "") + \
        "<p>Independent contractor gig. Every job is reviewed by our team and assigned to an approved AnyRun runner in the area. Apply to become a runner to be considered.</p>"
    ld = {"@context": "https://schema.org", "@type": "JobPosting", "title": no_dash(title), "description": no_dash(desc_html),
          "datePosted": posted, "validThrough": valid + "T23:59:00-07:00", "employmentType": "CONTRACTOR",
          "identifier": {"@type": "PropertyValue", "name": "AnyRun Logistics", "value": g["id"][:8]},
          "hiringOrganization": {"@type": "Organization", "name": "AnyRun Logistics", "sameAs": SITE, "logo": SITE + "/apple-touch-icon.png"},
          "jobLocation": {"@type": "Place", "address": {"@type": "PostalAddress", "addressLocality": city, "addressRegion": st, "addressCountry": "US"}},
          "directApply": False}
    el = errand_link(city, st, files)
    main = f"""<main>
<!-- anyrun-gig:{esc(g['id'])} -->
<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script>
  <section class="service-hero" style="padding-bottom:12px;">
    <div class="wrap" style="max-width:820px;">
      <p class="eyebrow">Open gig in {esc(city)}, {esc(st)}</p>
      <h1 style="max-width:24ch;">{esc(title)}</h1>
      <p class="lede">{meta}</p>
    </div>
  </section>
  <section style="padding-top:0;">
    <div class="wrap" style="max-width:820px;">
      <div class="gq-pre">{esc(body_txt)}</div>
      <h2 style="font-size:1.35rem;margin-top:26px;">How to get gigs like this</h2>
      <ol>
        <li><a href="become-a-runner.html">Apply to be a runner</a>. It takes about 2 minutes and it is free.</li>
        <li>We review every application by hand. Once you are approved, you get your own gigs board.</li>
        <li>Every job is carefully reviewed by our team. When one near you fits, we reach out to go over the details, and you accept it on your board. Exact addresses go only to the runner on the job.</li>
      </ol>
      <p class="muted">If this one is already assigned by the time you are approved, new gigs in {esc(city)} come to you the same way.</p>
      <div class="gq-cta"><a class="btn" href="become-a-runner.html">Apply to be a runner</a><a class="btn ghost" href="{city_slug(city, st)}">More gigs in {esc(city)}</a></div>
      <p class="muted">Need something done in {esc(city)} yourself? <a href="post-a-gig.html">Post a gig</a>{f' or see our <a href="{el}">errand service in {esc(city)}</a>' if el else ''}. All towns: <a href="local-gigs.html">local gigs</a>.</p>
    </div>
  </section>
</main>"""
    return page(gig_slug(g), f"{title} | Gig in {city}, {st} | AnyRun", desc_plain, f"Gig in {city}, {st}", main)

def build_city_page(city, st, open_g, filled, files):
    name = STATE_NAMES.get(st, st)
    el = errand_link(city, st, files)
    lst = "".join(gig_card(g) for g in open_g) if open_g else \
        f'<p>No open gigs in {esc(city)} right now. <a href="become-a-runner.html">Apply now</a> and we email you as soon as one opens near you.</p>'
    done = ""
    if filled:
        done = f'<h2 style="font-size:1.35rem;margin-top:26px;">Recently filled in {esc(city)}</h2>' + "".join(
            f'<p class="gq-done">{esc(gig_title(g))} &middot; filled</p>' for g in filled[:12])
    title = f"Gigs in {city}, {st}: Errands and Odd Jobs" + (" Open Now" if open_g else "") + " | AnyRun"
    desc = no_dash(f"Local gigs in {city}, {name}: errands, pickups, moving help and odd jobs posted on AnyRun. "
                   + (f"{len(open_g)} open now. " if open_g else "") + "Apply free to be considered for gigs near you.")[:300]
    bc = {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": 1, "name": "Home", "item": SITE + "/"},
        {"@type": "ListItem", "position": 2, "name": "Local gigs", "item": SITE + "/local-gigs.html"},
        {"@type": "ListItem", "position": 3, "name": f"Gigs in {city}, {st}", "item": f"{SITE}/{city_slug(city, st)}"}]}
    main = f"""<main>
<!-- anyrun-gig-city:{esc(city)}|{esc(st)} -->
<script type="application/ld+json">{json.dumps(bc, ensure_ascii=False)}</script>
  <section class="service-hero" style="padding-bottom:12px;">
    <div class="wrap" style="max-width:820px;">
      <p class="eyebrow">Local gigs &middot; {esc(name)}</p>
      <h1 style="max-width:22ch;">Gigs in {esc(city)}, {esc(st)}</h1>
      <p class="lede">Real gigs people in {esc(city)} posted on AnyRun: errands, pickups, moving help, waiting at home for a repair, and more. Every job is carefully reviewed by our team and assigned to an approved runner in the area.</p>
      <div class="gq-cta"><a class="btn" href="become-a-runner.html">Apply to be a runner</a><a class="btn ghost" href="post-a-gig.html">Post a gig in {esc(city)}</a></div>
    </div>
  </section>
  <section style="padding-top:0;">
    <div class="wrap" style="max-width:820px;">
      <h2 style="font-size:1.35rem;">Open now</h2>
      {lst}
      {done}
      <h2 style="font-size:1.35rem;margin-top:26px;">How it works</h2>
      <ol>
        <li><a href="become-a-runner.html">Apply</a> (about 2 minutes, free). You must be 18 or older.</li>
        <li>We approve you and email you a private link to your gigs board.</li>
        <li>Add your photo and how you want to be paid. When a job near you fits, we reach out to go over the details, and you accept it on your board.</li>
        <li>Do the gig, send a proof photo, and get paid.</li>
      </ol>
      <p class="muted">You are an independent contractor and you pick your own gigs. See the short <a href="runner-agreement.html">Runner Terms</a>.{f' Need help in {esc(city)}? See our <a href="{el}">errand service in {esc(city)}</a>.' if el else ''} All towns: <a href="local-gigs.html">local gigs</a>.</p>
    </div>
  </section>
</main>"""
    return page(city_slug(city, st), title, desc, f"Gigs in {city}, {st}", main)

def build_hub(cities):
    rows = []
    for (city, st), (o, f) in sorted(cities.items(), key=lambda kv: (-len(kv[1][0]), kv[0][1], kv[0][0])):
        n = f"{len(o)} open" if o else "no open gigs right now"
        rows.append(f'<div class="gq-card"><h3><a href="{city_slug(city, st)}">Gigs in {esc(city)}, {esc(st)}</a></h3><p class="gq-meta">{n}</p></div>')
    total = sum(len(o) for o, f in cities.values())
    main = f"""<main>
  <section class="service-hero" style="padding-bottom:12px;">
    <div class="wrap" style="max-width:820px;">
      <p class="eyebrow">Local gigs</p>
      <h1 style="max-width:22ch;">Local gigs near you</h1>
      <p class="lede">Errands, pickups, moving help and odd jobs that people posted on AnyRun, by town. Every job is reviewed by our team and assigned to an approved runner nearby.</p>
      <div class="gq-cta"><a class="btn" href="become-a-runner.html">Apply to be a runner</a><a class="btn ghost" href="post-a-gig.html">Post a gig</a></div>
    </div>
  </section>
  <section style="padding-top:0;">
    <div class="wrap" style="max-width:820px;">
      {''.join(rows) if rows else '<p>New gigs are posted here as they are approved. <a href="become-a-runner.html">Apply now</a> to get them by email.</p>'}
      <p class="muted" style="margin-top:20px;">Don't see your town? Runners in every state can apply. When a gig is approved near you, it shows up here, and we reach out to approved runners who fit.</p>
    </div>
  </section>
</main>"""
    desc = "Local gigs by town: errands, pickups, moving help and odd jobs posted on AnyRun." + (f" {total} open now." if total else "") + " Apply free to be considered."
    return page("local-gigs.html", "Local Gigs Near You: Errands and Odd Jobs by Town | AnyRun", desc, "Local Gigs", main)

def write_if_changed(name, content, changed):
    path = os.path.join(ROOT, name)
    old = open(path, encoding="utf-8").read() if os.path.exists(path) else None
    if old != content:
        open(path, "w", encoding="utf-8").write(content)
        changed.append(name)

def main():
    files = tracked_files()
    gigs = fetch_gigs()
    for g in gigs:
        raw = (g.get("state") or "").strip()
        g["st"] = raw.upper() if len(raw) == 2 else NAME_TO_ST.get(raw.lower().replace(".", ""), raw)
        g["city"] = (g.get("city") or "").strip().title() if (g.get("city") or "").islower() else (g.get("city") or "").strip()
    gigs = [g for g in gigs if g["city"] and len(g["st"]) == 2]
    open_g = [g for g in gigs if g["status"] == "open"]
    filled = [g for g in gigs if g["status"] != "open"]
    changed, removed = [], []

    # 1. gig pages (open only); remove pages for gigs that closed
    want = {}
    for g in open_g:
        want[gig_slug(g)] = build_gig_page(g, files)
    for name in sorted(os.listdir(ROOT)):
        if name.startswith("open-gig-") and name.endswith(".html") and name not in want:
            if "<!-- anyrun-gig:" in open(os.path.join(ROOT, name), encoding="utf-8").read():
                os.remove(os.path.join(ROOT, name)); removed.append(name)
    for name, content in want.items():
        write_if_changed(name, content, changed)

    # 2. town pages: every town with gigs now, plus every town page that already exists (kept forever)
    cities = {}
    for g in gigs:
        cities.setdefault((g["city"], g["st"]), ([], []))[0 if g["status"] == "open" else 1].append(g)
    for name in os.listdir(ROOT):
        if name.startswith("gigs-in-") and name.endswith(".html"):
            m = re.search(r"<!-- anyrun-gig-city:(.+?)\|([A-Z]{2}) -->", open(os.path.join(ROOT, name), encoding="utf-8").read())
            if m:
                cities.setdefault((html.unescape(m.group(1)), m.group(2)), ([], []))
    for (city, st), (o, f) in cities.items():
        write_if_changed(city_slug(city, st), build_city_page(city, st, o, f, files), changed)

    # 3. hub and sitemap
    write_if_changed("local-gigs.html", build_hub(cities), changed)
    today = datetime.date.today().isoformat()
    old_lm = {}
    sm_path = os.path.join(ROOT, "sitemap-gigs.xml")
    if os.path.exists(sm_path):
        for loc, lm in re.findall(r"<loc>(.*?)</loc><lastmod>(.*?)</lastmod>", open(sm_path, encoding="utf-8").read()):
            old_lm[loc] = lm
    urls = ["local-gigs.html", "post-a-gig.html"] + sorted(city_slug(c, s) for c, s in cities) + sorted(want)
    sm = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    for u in urls:
        loc = f"{SITE}/{u}"
        lm = today if (u in changed or loc not in old_lm) else old_lm[loc]
        sm.append(f"  <url><loc>{loc}</loc><lastmod>{lm}</lastmod></url>")
    sm.append("</urlset>")
    write_if_changed("sitemap-gigs.xml", "\n".join(sm) + "\n", changed)

    print(f"open gigs: {len(open_g)}, towns: {len(cities)}, changed: {len(changed)}, removed: {len(removed)}")
    for n in changed + removed:
        print("  ", n)
    ping = [f"{SITE}/{n}" for n in changed + removed if n.endswith(".html")]
    if "--ping-file" in sys.argv:  # GitHub Actions: save the list, ping after the site is deployed
        open(sys.argv[sys.argv.index("--ping-file") + 1], "w").write("\n".join(ping))
    elif ping and "--no-ping" not in sys.argv:
        indexnow(ping)

def indexnow(ping):
        body = json.dumps({"host": "anyrunlogistics.com", "key": INDEXNOW_KEY, "keyLocation": f"{SITE}/{INDEXNOW_KEY}.txt", "urlList": ping[:10000]}).encode()
        try:
            r = urllib.request.urlopen(urllib.request.Request("https://api.indexnow.org/indexnow", data=body, method="POST",
                                                              headers={"Content-Type": "application/json; charset=utf-8"}), timeout=30)
            print("IndexNow:", r.status, len(ping), "urls")
        except Exception as ex:
            print("IndexNow failed:", ex)

if __name__ == "__main__":
    if "--ping-from" in sys.argv:
        lst = [u for u in open(sys.argv[sys.argv.index("--ping-from") + 1]).read().split("\n") if u.strip()]
        if lst: indexnow(lst)
    else:
        main()
