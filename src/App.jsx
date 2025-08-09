import React, { useEffect, useMemo, useRef, useState } from "react";

/**
 * Tümör Konseyi – Tek Dosya React Uygulaması (AJCC-8 otomatik evreleme ile)
 * -------------------------------------------------
 * Özellikler
 * - Çok bölümlü form (Kimlik, Klinik, Tanı/Patoloji, Görüntüleme, Evreleme, Tedavi Geçmişi, Konsey, Plan, Toplantı, Onam, Ekler)
 * - Zorunlu alan kontrolü (temel)
 * - Otomatik yerel kayıt (localStorage)
 * - JSON içe/dışa aktarma
 * - Yazdır/ PDF olarak kaydet (tarayıcı Yazdır → PDF)
 * - AJCC-8 için basitleştirilmiş otomatik evre hesaplama
 * - Dahili küçük test paneli (geliştirici amaçlı)
 * 
 * Kullanım
 * - Bu bileşeni varsayılan export ile render edin (Vite/CRA/Next CSR)
 * - Yazdır/PDF: Üstteki “Raporu Yazdır / PDF” butonuna tıklayın → Tarayıcı yazdır menüsünden PDF seçin.
 */

const sections = [
  { id: "kimlik", title: "1) Hasta Bilgileri" },
  { id: "klinik", title: "2) Klinik Özet" },
  { id: "tani", title: "3) Tanı ve Patoloji" },
  { id: "goruntuleme", title: "4) Görüntüleme" },
  { id: "evreleme", title: "5) Evreleme (AJCC)" },
  { id: "tedavi", title: "6) Önceki Tedaviler" },
  { id: "konsey", title: "7) Konsey Tartışması ve Öneriler" },
  { id: "plan", title: "8) Plan ve Takip" },
  { id: "toplanti", title: "9) Toplantı Bilgileri" },
  { id: "onam", title: "10) Onam ve Veri Paylaşımı" },
  { id: "ekler", title: "11) Ekler & Kalite" },
];

const defaultData = {
  // Kimlik
  mrn: "",
  patient_name: "",
  national_id: "",
  dob: "",
  sex: "",
  center: "",
  referring_physician: "",
  // Klinik
  chief_complaint: "",
  history_present_illness: "",
  pmh: "",
  psh: "",
  meds: "",
  allergies: "",
  performance: "",
  // Tanı
  primary_site: "",
  subsite: "",
  histology: "",
  hpv_p16: "",
  grade: "",
  diagnosis_date: "",
  // Görüntüleme
  imaging_modalities: [],
  imaging_summary: "",
  // Evreleme
  tnm_system: "AJCC 8",
  ct: "",
  cn: "",
  cm: "",
  stage_group: "",
  // Tedavi
  prior_surgery: "",
  prior_rt: "",
  prior_ctx: "",
  // Konsey
  discussion_points: "",
  treatment_options: [],
  final_recommendation: "",
  clinical_trials: "",
  need_additional_workup: [],
  // Plan
  responsible_services: "",
  timeline: "",
  follow_up: "",
  // Toplantı
  board_date: "",
  board_mode: "",
  attendees: "",
  presenter: "",
  // Onam
  patient_consent: "",
  data_sharing: "",
  // Ekler & Kalite
  attachments: "",
  case_priority: "",
  qa_flags: "",
};

const requiredFields = [
  "mrn",
  "patient_name",
  "chief_complaint",
  "history_present_illness",
  "primary_site",
  "histology",
  "tnm_system",
  "ct",
  "cn",
  "cm",
  "discussion_points",
  "final_recommendation",
  "responsible_services",
  "follow_up",
  "board_date",
  "attendees",
];

const SEX = ["Kadın", "Erkek", "Diğer/Bilinmiyor"];
const PERFORMANCE = ["ECOG 0", "ECOG 1", "ECOG 2", "ECOG 3", "ECOG 4"];
const PRIMARY = [
  "Larinks",
  "Hipofarenks",
  "Orofarenks",
  "Nazofarenks",
  "Oral Kavite",
  "Tiroid",
  "Nazal/Sinüs",
  "Diğer",
];
const HISTO = [
  "Skuamöz Hücreli Karsinom",
  "Papiller Tiroid Karsinomu",
  "Foliküler",
  "Medüller",
  "Anaplastik",
  "Lenfoma",
  "Adenokarsinom",
  "Diğer",
];
const HPV = ["Pozitif", "Negatif", "Bilinmiyor/Uygulanmadı"];
const GRADE = ["G1", "G2", "G3", "Bilinmiyor"];
const IMG = ["BT", "MRG", "PET-BT", "USG", "Diğer"];
const TNM = ["AJCC 7", "AJCC 8", "Diğer"];
const TREAT = [
  "Cerrahi",
  "Radyoterapi",
  "Kemoterapi",
  "Kemo-Radyoterapi",
  "İmmünoterapi",
  "Hedefe Yönelik Tedavi",
  "Palyatif Bakım",
  "Takip",
];
const WORKUP = [
  "Biyopsi",
  "İleri Görüntüleme",
  "Patoloji Revizyonu",
  "Moleküler Test",
  "Diğer",
];
const MODES = ["Yüz yüze", "Çevrimiçi", "Hibrit"];
const CONSENT = ["Alındı", "Planlanıyor", "Uygulanamaz"];
const SHARE = ["Paylaşılabilir", "Kısıtlı", "Paylaşılamaz"];
const PRIORITY = ["Acil", "Öncelikli", "Rutin"];

// ------------------ AJCC-8 Otomatik Evreleme Yardımcıları (basitleştirilmiş, regexsiz) ------------------
function cleanTNM(val, prefix) {
  if (!val) return "";
  let s = String(val).toUpperCase().trim();
  while (s.indexOf(" ") !== -1) s = s.replace(" ", ""); // boşlukları kaldır
  if (s.startsWith("C" + prefix)) s = s.slice(1); // baştaki "c" öneki
  if (s.startsWith(prefix)) s = s.slice(prefix.length); // T/N/M harfini kaldır
  return s;
}
function parseTN(val) {
  const s = cleanTNM(val, "T");
  if (!s) return null;
  const num = parseInt(s[0], 10);
  const sub = s.length > 1 ? s[1] : "";
  if (isNaN(num)) return null;
  return { num, sub };
}
function parseNN(val) {
  const s = cleanTNM(val, "N");
  if (s === "") return { num: 0, sub: "" };
  const num = parseInt(s[0], 10);
  const sub = s.length > 1 ? s[1] : "";
  if (isNaN(num)) return null;
  return { num, sub };
}
function parseMM(val) {
  const s = cleanTNM(val, "M");
  if (s === "") return null;
  if (s[0] === "1") return 1;
  if (s[0] === "0") return 0;
  const num = parseInt(s[0], 10);
  return isNaN(num) ? null : num;
}
function getAge(dobStr) {
  if (!dobStr) return null;
  const dob = new Date(dobStr);
  if (isNaN(dob)) return null;
  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const m = today.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) age--;
  return age;
}
// Genel HNSCC (oral kavite, larinks, hipofarenks vb.) basitleştirilmiş kurallar
function stageGeneric(t, n, m) {
  if (m === 1) return "IV (M1)";
  if (!t || n == null || m == null) return "";
  const T = t.num; const N = n.num;
  if (T === 1 && N === 0) return "I";
  if (T === 2 && N === 0) return "II";
  if ((T === 3 && N === 0) || (T >= 1 && T <= 3 && N === 1)) return "III";
  if (T === 4 && t.sub === "B") return "IVB"; // T4b → IVB
  if (N === 3) return "IVB";
  if (T === 4 && (N === 0 || N === 1)) return "IVA"; // T4a, N0-1 → IVA
  if (N === 2) return "IVA";
  return "";
}
// Orofarenks HPV/p16 pozitif (AJCC-8) basitleştirilmiş
function stageOropharynxP16Pos(t, n, m) {
  if (m === 1) return "IV (M1)";
  if (!t || n == null || m == null) return "";
  const T = t.num; const N = n.num;
  if ((T <= 2) && (N <= 1)) return "I"; // T0-2 N0-1
  if ((T <= 2 && N === 2) || (T === 3 && N <= 2)) return "II"; // T0-2 N2 veya T3 N0-2
  if (T === 4 || N === 3) return "III";
  return "";
}
// Tiroid (Papiller/Foliküler) basitleştirilmiş
function stageThyroid(age, t, n, m) {
  if (m === 1) return age != null && age < 55 ? "II (M1)" : "IV (M1)";
  if (!t || n == null || m == null) return "";
  if (age != null && age < 55) return "I"; // <55 yaş, M0
  const T = t.num; const N = n.num;
  if (T <= 2 && N === 0) return "I";
  if ((T === 3 && N === 0) || (N === 1)) return "II";
  if (T === 4 && t.sub === "A") return "III";
  if (T === 4 && t.sub === "B") return "IVB";
  return "";
}
function computeAJCC8(primary, hpv, histology, dob, ct, cn, cm) {
  const t = parseTN(ct); const n = parseNN(cn); const m = parseMM(cm);
  const site = (primary || "").toLowerCase();
  const isOro = site.indexOf("orofarenk") !== -1;
  const isThy = site.indexOf("tiroid") !== -1;
  if (isOro && String(hpv || "").toLowerCase().indexOf("poz") === 0) {
    return stageOropharynxP16Pos(t, n, m) || "(belirsiz)";
  }
  if (
    isThy && (
      String(histology || "").toLowerCase().indexOf("papiller") !== -1 ||
      String(histology || "").toLowerCase().indexOf("folik") !== -1
    )
  ) {
    const age = getAge(dob);
    return stageThyroid(age, t, n, m) || "(belirsiz)";
  }
  return stageGeneric(t, n, m) || "(belirsiz)";
}

function Section({ title, children }) {
  return (
    <section className="bg-white rounded-2xl shadow p-6 mb-6 border border-gray-100">
      <h2 className="text-lg font-semibold mb-4">{title}</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">{children}</div>
    </section>
  );
}

function TextField({ label, value, onChange, required, placeholder, type = "text" }) {
  return (
    <div className="flex flex-col">
      <label className="text-sm font-medium mb-1">
        {label} {required && <span className="text-red-500">*</span>}
      </label>
      <input
        type={type}
        className="border rounded-xl px-3 py-2 focus:outline-none focus:ring w-full"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

function TextArea({ label, value, onChange, required, rows = 4, placeholder }) {
  return (
    <div className="flex flex-col md:col-span-2">
      <label className="text-sm font-medium mb-1">
        {label} {required && <span className="text-red-500">*</span>}
      </label>
      <textarea
        className="border rounded-xl px-3 py-2 focus:outline-none focus:ring w-full"
        rows={rows}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

function Select({ label, value, onChange, options, required }) {
  return (
    <div className="flex flex-col">
      <label className="text-sm font-medium mb-1">
        {label} {required && <span className="text-red-500">*</span>}
      </label>
      <select
        className="border rounded-xl px-3 py-2 focus:outline-none focus:ring w-full bg-white"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">Seçiniz</option>
        {options.map((opt) => (
          <option key={opt} value={opt}>
            {opt}
          </option>
        ))}
      </select>
    </div>
  );
}

function MultiSelect({ label, values, onChange, options, hint }) {
  const toggle = (opt) => {
    if (values.includes(opt)) onChange(values.filter((v) => v !== opt));
    else onChange([...values, opt]);
  };
  return (
    <div className="flex flex-col md:col-span-2">
      <label className="text-sm font-medium mb-2">{label}</label>
      <div className="flex flex-wrap gap-2">
        {options.map((opt) => (
          <button
            key={opt}
            type="button"
            onClick={() => toggle(opt)}
            className={`px-3 py-1 rounded-full border ${values.includes(opt) ? "bg-gray-900 text-white" : "bg-white"}`}
          >
            {opt}
          </button>
        ))}
      </div>
      {hint && <p className="text-xs text-gray-500 mt-1">{hint}</p>}
    </div>
  );
}

function useAutosave(key, initial) {
  const [data, setData] = useState(() => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : initial;
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    localStorage.setItem(key, JSON.stringify(data));
  }, [key, data]);
  return [data, setData];
}

function useValidation(data) {
  const missing = useMemo(() => {
    return requiredFields.filter((f) => !String(data[f] ?? "").trim() || (Array.isArray(data[f]) && data[f].length === 0));
  }, [data]);
  return { valid: missing.length === 0, missing };
}

function Toolbar({ onReset, onPrint, onExport, onImport, valid, missing, onToggleTests, showTests }) {
  return (
    <div className="sticky top-0 z-50 bg-white/80 backdrop-blur supports-[backdrop-filter]:bg-white/60 border-b">
      <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center gap-2">
        <h1 className="text-xl font-semibold mr-auto">Tümör Konseyi Uygulaması</h1>
        <button className="px-3 py-2 rounded-xl border" onClick={onReset}>Yeni Olgu</button>
        <button className="px-3 py-2 rounded-xl border" onClick={onExport}>Dışa Aktar (JSON)</button>
        <button className="px-3 py-2 rounded-xl border" onClick={onImport}>İçe Aktar (JSON)</button>
        <button className="px-3 py-2 rounded-xl border" onClick={onPrint}>Raporu Yazdır / PDF</button>
        <button className="px-3 py-2 rounded-xl border" onClick={onToggleTests}>{showTests ? "Testleri Gizle" : "Testleri Göster"}</button>
        <span className={`text-sm ${valid ? "text-green-700" : "text-red-600"}`}>
          {valid ? "Form hazır" : `Eksik alan sayısı: ${missing.length}`}
        </span>
      </div>
    </div>
  );
}

function Report({ data }, ref) {
  return (
    <div ref={ref} className="print:block hidden">
      <div className="p-8 text-sm">
        <h1 className="text-2xl font-bold text-center">TÜMÖR KONSEYİ RAPORU</h1>
        <p className="text-right text-xs mt-2">Oluşturma zamanı: {new Date().toLocaleString()}</p>
        <hr className="my-4" />

        <h2 className="font-semibold">Toplantı</h2>
        <p><b>Tarih:</b> {data.board_date || "-"} | <b>Şekil:</b> {data.board_mode || "-"}</p>
        <p><b>Katılımcılar:</b> {data.attendees || "-"}</p>
        <p><b>Olguyu sunan:</b> {data.presenter || "-"}</p>

        <h2 className="font-semibold mt-4">1) Hasta Bilgileri</h2>
        <p><b>MRN:</b> {data.mrn || "-"} | <b>Ad Soyad:</b> {data.patient_name || "-"}</p>
        <p><b>Doğum:</b> {data.dob || "-"} | <b>Cinsiyet:</b> {data.sex || "-"}</p>
        <p><b>Merkez:</b> {data.center || "-"} | <b>Sevk Eden:</b> {data.referring_physician || "-"}</p>

        <h2 className="font-semibold mt-4">2) Klinik Özet</h2>
        <p><b>Şikayet:</b> {data.chief_complaint || "-"}</p>
        <p><b>HPI:</b> {data.history_present_illness || "-"}</p>
        <p><b>Komorbiditeler:</b> {data.pmh || "-"}</p>
        <p><b>İlaçlar:</b> {data.meds || "-"} | <b>Alerjiler:</b> {data.allergies || "-"}</p>
        <p><b>Performans:</b> {data.performance || "-"}</p>

        <h2 className="font-semibold mt-4">3) Tanı & Patoloji</h2>
        <p><b>Primer/Alt bölge:</b> {data.primary_site || "-"} / {data.subsite || "-"}</p>
        <p><b>Histoloji:</b> {data.histology || "-"} | <b>HPV/p16:</b> {data.hpv_p16 || "-"}</p>
        <p><b>Derece:</b> {data.grade || "-"} | <b>Tanı tarihi:</b> {data.diagnosis_date || "-"}</p>

        <h2 className="font-semibold mt-4">4) Görüntüleme</h2>
        <p><b>Yöntemler:</b> {data.imaging_modalities?.join(", ") || "-"}</p>
        <p><b>Özet:</b> {data.imaging_summary || "-"}</p>

        <h2 className="font-semibold mt-4">5) Evreleme (AJCC)</h2>
        <p><b>TNM Sürümü:</b> {data.tnm_system || "-"}</p>
        <p><b>cT/cN/cM:</b> {data.ct || "-"}/{data.cn || "-"}/{data.cm || "-"} | <b>Evre:</b> {data.stage_group || "-"}</p>

        <h2 className="font-semibold mt-4">6) Önceki Tedaviler</h2>
        <p><b>Cerrahi:</b> {data.prior_surgery || "-"}</p>
        <p><b>Radyoterapi:</b> {data.prior_rt || "-"}</p>
        <p><b>Sistemik:</b> {data.prior_ctx || "-"}</p>

        <h2 className="font-semibold mt-4">7) Konsey Tartışması & Öneri</h2>
        <p><b>Tartışma başlıkları:</b> {data.discussion_points || "-"}</p>
        <p><b>Seçenekler:</b> {data.treatment_options?.join(", ") || "-"}</p>
        <p><b>Nihai öneri:</b> {data.final_recommendation || "-"}</p>
        <p><b>Klinik araştırmalar:</b> {data.clinical_trials || "-"}</p>
        <p><b>Ek tetkik:</b> {data.need_additional_workup?.join(", ") || "-"}</p>

        <h2 className="font-semibold mt-4">8) Plan & Takip</h2>
        <p><b>Sorumlu birimler:</b> {data.responsible_services || "-"}</p>
        <p><b>Zaman çizelgesi:</b> {data.timeline || "-"}</p>
        <p><b>Takip planı:</b> {data.follow_up || "-"}</p>

        <h2 className="font-semibold mt-4">9) Onam & Veri</h2>
        <p><b>Aydınlatılmış onam:</b> {data.patient_consent || "-"} | <b>Veri paylaşımı:</b> {data.data_sharing || "-"}</p>

        <h2 className="font-semibold mt-4">10) Ekler & Kalite</h2>
        <p><b>Ekler:</b> {data.attachments || "-"}</p>
        <p><b>Öncelik:</b> {data.case_priority || "-"} | <b>QA notları:</b> {data.qa_flags || "-"}</p>
      </div>
    </div>
  );
}

const ReportForward = React.forwardRef(Report);

function TestPanel() {
  const tests = [
    {
      name: "Genel HNSCC: T1N0M0 → I",
      input: { primary: "Larinks", hpv: "", histo: "Skuamöz Hücreli Karsinom", dob: "1980-01-01", ct: "T1", cn: "N0", cm: "M0" },
      expected: "I",
    },
    {
      name: "Genel HNSCC: T3N1M0 → III",
      input: { primary: "Oral Kavite", hpv: "", histo: "Skuamöz Hücreli Karsinom", dob: "1975-01-01", ct: "T3", cn: "N1", cm: "M0" },
      expected: "III",
    },
    {
      name: "Genel HNSCC: T4aN0M0 → IVA",
      input: { primary: "Hipofarenks", hpv: "", histo: "Skuamöz Hücreli Karsinom", dob: "1970-01-01", ct: "T4a", cn: "N0", cm: "M0" },
      expected: "IVA",
    },
    {
      name: "Orofarenks p16+: T2N1M0 → I",
      input: { primary: "Orofarenks", hpv: "Pozitif", histo: "Skuamöz Hücreli Karsinom", dob: "1985-01-01", ct: "T2", cn: "N1", cm: "M0" },
      expected: "I",
    },
    {
      name: "Orofarenks p16+: T3N2M0 → II",
      input: { primary: "Orofarenks", hpv: "Pozitif", histo: "Skuamöz Hücreli Karsinom", dob: "1985-01-01", ct: "T3", cn: "N2", cm: "M0" },
      expected: "II",
    },
    {
      name: "Orofarenks p16+: T4N0M0 → III",
      input: { primary: "Orofarenks", hpv: "Pozitif", histo: "Skuamöz Hücreli Karsinom", dob: "1985-01-01", ct: "T4b", cn: "N0", cm: "M0" },
      expected: "III",
    },
    {
      name: "Tiroid (<55 yaş): M0 → I",
      input: { primary: "Tiroid", hpv: "", histo: "Papiller Tiroid Karsinomu", dob: "1990-02-02", ct: "T3", cn: "N1", cm: "M0" },
      expected: "I",
    },
    {
      name: "Tiroid (≥55 yaş): T1N0M0 → I",
      input: { primary: "Tiroid", hpv: "", histo: "Papiller Tiroid Karsinomu", dob: "1960-02-02", ct: "T1", cn: "N0", cm: "M0" },
      expected: "I",
    },
    {
      name: "Tiroid (≥55 yaş): T3N0M0 → II",
      input: { primary: "Tiroid", hpv: "", histo: "Papiller Tiroid Karsinomu", dob: "1950-02-02", ct: "T3", cn: "N0", cm: "M0" },
      expected: "II",
    },
    {
      name: "Tiroid (<55 yaş): M1 → II (M1)",
      input: { primary: "Tiroid", hpv: "", histo: "Papiller Tiroid Karsinomu", dob: "1995-02-02", ct: "T1", cn: "N0", cm: "M1" },
      expected: "II (M1)",
    },
  ];

  const results = tests.map((t) => {
    const got = computeAJCC8(t.input.primary, t.input.hpv, t.input.histo, t.input.dob, t.input.ct, t.input.cn, t.input.cm);
    const pass = got === t.expected;
    return { ...t, got, pass };
  });

  const passed = results.filter((r) => r.pass).length;

  return (
    <section className="bg-white rounded-2xl shadow p-6 mb-6 border border-gray-100">
      <h2 className="text-lg font-semibold mb-4">Geliştirici Testleri (AJCC-8, özet kurallar)</h2>
      <p className="text-sm mb-2">Toplam {results.length} test – <span className={passed === results.length ? "text-green-700" : "text-red-600"}>{passed}/{results.length}</span> geçti.</p>
      <div className="overflow-auto">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="text-left border-b">
              <th className="py-1 pr-2">Test</th>
              <th className="py-1 pr-2">Beklenen</th>
              <th className="py-1 pr-2">Sonuç</th>
              <th className="py-1 pr-2">Durum</th>
            </tr>
          </thead>
          <tbody>
            {results.map((r, i) => (
              <tr key={i} className="border-b last:border-0">
                <td className="py-1 pr-2">{r.name}</td>
                <td className="py-1 pr-2 font-medium">{r.expected}</td>
                <td className="py-1 pr-2">{r.got}</td>
                <td className={`py-1 pr-2 font-medium ${r.pass ? "text-green-700" : "text-red-600"}`}>{r.pass ? "✔" : "✖"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default function TumorBoardApp() {
  const [data, setData] = useAutosave("tumor-board-form", defaultData);
  const [active, setActive] = useState(sections[0].id);
  const [showTests, setShowTests] = useState(false);
  const reportRef = useRef(null);
  const { valid, missing } = useValidation(data);

  const set = (key) => (val) => setData((d) => ({ ...d, [key]: val }));

  const handleReset = () => {
    if (confirm("Yeni olgu oluşturulsun mu? (Kaydedilmemiş veriler silinecek)")) {
      setData(defaultData);
      setActive(sections[0].id);
    }
  };

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `tumor_konseyi_${data.mrn || "olgu"}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = async () => {
    const inp = document.createElement("input");
    inp.type = "file";
    inp.accept = ".json";
    inp.onchange = async () => {
      const file = inp.files?.[0];
      if (!file) return;
      const text = await file.text();
      try {
        const obj = JSON.parse(text);
        setData({ ...defaultData, ...obj });
      } catch (e) {
        alert("Geçersiz JSON dosyası");
      }
    };
    inp.click();
  };

  const handlePrint = () => {
    window.print();
  };

  useEffect(() => {
    // Basit örnek: cM = 1 ise evreyi en az IV (öneri) olarak işaretle (kullanıcı isterse üzerine yazabilir)
    const cmClean = String(data.cm || "").trim().toUpperCase();
    if ((cmClean === "1" || cmClean === "M1") && !data.stage_group) {
      setData((d) => ({ ...d, stage_group: "IV (öneri)" }));
    }
  }, [data.cm]);

  return (
    <div className="min-h-screen bg-gray-50">
      <style>{`
        @media print {
          .print\\:hidden { display: none !important; }
          .print\\:block { display: block !important; }
        }
      `}</style>

      <Toolbar
        onReset={handleReset}
        onPrint={handlePrint}
        onExport={handleExport}
        onImport={handleImport}
        valid={valid}
        missing={missing}
        onToggleTests={() => setShowTests((v) => !v)}
        showTests={showTests}
      />

      <main className="max-w-6xl mx-auto px-4 py-6 print:hidden">
        {/* Sekme başlıkları */}
        <div className="flex gap-2 overflow-auto pb-2 mb-4">
          {sections.map((s) => (
            <button
              key={s.id}
              className={`px-3 py-2 rounded-xl border whitespace-nowrap ${
                active === s.id ? "bg-gray-900 text-white" : "bg-white"
              }`}
              onClick={() => setActive(s.id)}
            >
              {s.title}
            </button>
          ))}
        </div>

        {/* Form alanları */}
        {active === "kimlik" && (
          <Section title="1) Hasta Bilgileri">
            <TextField label="MRN" value={data.mrn} onChange={set("mrn")} required />
            <TextField label="Ad Soyad" value={data.patient_name} onChange={set("patient_name")} required />
            <TextField label="T.C. Kimlik No" value={data.national_id} onChange={set("national_id")} />
            <TextField label="Doğum Tarihi" type="date" value={data.dob} onChange={set("dob")} />
            <Select label="Cinsiyet" value={data.sex} onChange={set("sex")} options={SEX} />
            <TextField label="Merkez / Hastane" value={data.center} onChange={set("center")} />
            <TextField label="Sevk Eden Hekim/Klinik" value={data.referring_physician} onChange={set("referring_physician")} />
          </Section>
        )}

        {active === "klinik" && (
          <Section title="2) Klinik Özet">
            <TextArea label="Başvuru Şikayeti" value={data.chief_complaint} onChange={set("chief_complaint")} required />
            <TextArea label="Hastalık Öyküsü (HPI)" value={data.history_present_illness} onChange={set("history_present_illness")} required />
            <TextArea label="Özgeçmiş (Komorbiditeler)" value={data.pmh} onChange={set("pmh")} />
            <TextArea label="Soygeçmiş" value={data.psh} onChange={set("psh")} />
            <TextArea label="Kullandığı İlaçlar/Antikoagülanlar" value={data.meds} onChange={set("meds")} />
            <TextArea label="Alerjiler" value={data.allergies} onChange={set("allergies")} />
            <Select label="Performans Durumu" value={data.performance} onChange={set("performance")} options={PERFORMANCE} />
          </Section>
        )}

        {active === "tani" && (
          <Section title="3) Tanı ve Patoloji">
            <Select label="Primer Tümör Lokasyonu" required value={data.primary_site} onChange={set("primary_site")} options={PRIMARY} />
            <TextField label="Alt Bölge" value={data.subsite} onChange={set("subsite")} />
            <Select label="Histoloji" required value={data.histology} onChange={set("histology")} options={HISTO} />
            <Select label="HPV/p16" value={data.hpv_p16} onChange={set("hpv_p16")} options={HPV} />
            <Select label="Tümör Derecesi (Gradasyon)" value={data.grade} onChange={set("grade")} options={GRADE} />
            <TextField label="Tanı Tarihi" type="date" value={data.diagnosis_date} onChange={set("diagnosis_date")} />
          </Section>
        )}

        {active === "goruntuleme" && (
          <Section title="4) Görüntüleme">
            <MultiSelect label="Görüntüleme Yöntemleri" values={data.imaging_modalities} onChange={set("imaging_modalities")} options={IMG} />
            <TextArea label="Görüntüleme Özet Bulguları" value={data.imaging_summary} onChange={set("imaging_summary")} />
          </Section>
        )}

        {active === "evreleme" && (
          <Section title="5) Evreleme (AJCC)">
            <Select label="TNM Sürümü" required value={data.tnm_system} onChange={set("tnm_system")} options={TNM} />
            <TextField label="cT" required value={data.ct} onChange={set("ct")} placeholder="Örn: T1, T2, T3, T4a" />
            <TextField label="cN" required value={data.cn} onChange={set("cn")} placeholder="Örn: N0, N1, N2" />
            <TextField label="cM" required value={data.cm} onChange={set("cm")} placeholder="Örn: M0, M1" />
            <div className="md:col-span-2 flex items-center gap-2">
              <TextField label="Evre Grubu" value={data.stage_group} onChange={set("stage_group")} placeholder="Otomatik/manuel" />
              <button
                type="button"
                className="mt-6 px-3 py-2 rounded-xl border"
                onClick={() => {
                  const st = computeAJCC8(
                    data.primary_site,
                    data.hpv_p16,
                    data.histology,
                    data.dob,
                    data.ct,
                    data.cn,
                    data.cm
                  );
                  setData((d) => ({ ...d, stage_group: st }));
                }}
              >
                AJCC-8 Otomatik Hesapla
              </button>
            </div>
          </Section>
        )}

        {active === "tedavi" && (
          <Section title="6) Önceki Tedaviler">
            <TextArea label="Önceki Cerrahi" value={data.prior_surgery} onChange={set("prior_surgery")} />
            <TextArea label="Önceki Radyoterapi" value={data.prior_rt} onChange={set("prior_rt")} />
            <TextArea label="Önceki Sistemik Tedavi" value={data.prior_ctx} onChange={set("prior_ctx")} />
          </Section>
        )}

        {active === "konsey" && (
          <Section title="7) Konsey Tartışması ve Öneriler">
            <TextArea label="Konsey Tartışma Başlıkları" required value={data.discussion_points} onChange={set("discussion_points")} />
            <MultiSelect label="Değerlendirilen Tedavi Seçenekleri" values={data.treatment_options} onChange={set("treatment_options")} options={TREAT} />
            <TextArea label="Konsey Nihai Önerisi" required value={data.final_recommendation} onChange={set("final_recommendation")} />
            <TextArea label="Uygun Klinik Araştırmalar" value={data.clinical_trials} onChange={set("clinical_trials")} />
            <MultiSelect label="Ek Tetkik Gereksinimi" values={data.need_additional_workup} onChange={set("need_additional_workup")} options={WORKUP} />
          </Section>
        )}

        {active === "plan" && (
          <Section title="8) Plan ve Takip">
            <TextArea label="Sorumlu Birimler/Hekimler" required value={data.responsible_services} onChange={set("responsible_services")} />
            <TextArea label="Zaman Çizelgesi (Planlanan Tarihler)" value={data.timeline} onChange={set("timeline")} />
            <TextArea label="Takip Planı" required value={data.follow_up} onChange={set("follow_up")} />
          </Section>
        )}

        {active === "toplanti" && (
          <Section title="9) Toplantı Bilgileri">
            <TextField label="Konsey Tarihi" required type="date" value={data.board_date} onChange={set("board_date")} />
            <Select label="Toplantı Şekli" value={data.board_mode} onChange={set("board_mode")} options={MODES} />
            <TextArea label="Katılımcılar (İsim/Branş)" required value={data.attendees} onChange={set("attendees")} />
            <TextField label="Olguyu Sunan" value={data.presenter} onChange={set("presenter")} />
          </Section>
        )}

        {active === "onam" && (
          <Section title="10) Onam ve Veri Paylaşımı">
            <Select label="Aydınlatılmış Onam Durumu" value={data.patient_consent} onChange={set("patient_consent")} options={CONSENT} />
            <Select label="Veri Paylaşım Yetkisi" value={data.data_sharing} onChange={set("data_sharing")} options={SHARE} />
          </Section>
        )}

        {active === "ekler" && (
          <Section title="11) Ekler & Kalite">
            <TextArea label="Ekler (Rapor/İmaj Linki veya Dosya Adı)" value={data.attachments} onChange={set("attachments")} />
            <Select label="Olgu Önceliği" value={data.case_priority} onChange={set("case_priority")} options={PRIORITY} />
            <TextArea label="Kalite Güvencesi Notları" value={data.qa_flags} onChange={set("qa_flags")} />
          </Section>
        )}

        {/* Geliştirici test paneli */}
        {showTests && <TestPanel />}

        {/* Eksik alan uyarısı */}
        {!valid && (
          <div className="bg-yellow-50 border border-yellow-200 text-yellow-800 rounded-xl p-4">
            <p className="font-medium mb-2">Lütfen aşağıdaki zorunlu alanları tamamlayın:</p>
            <ul className="list-disc list-inside text-sm">
              {missing.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          </div>
        )}
      </main>

      {/* Yazdırılabilir rapor */}
      <ReportForward ref={reportRef} data={data} />

      <footer className="print:hidden text-center text-xs text-gray-500 py-8">
        © {new Date().getFullYear()} Tümör Konseyi – Klinik kullanım içindir.
      </footer>
    </div>
  );
}
