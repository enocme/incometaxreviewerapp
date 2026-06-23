const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const STORAGE_KEY = "tax-return-review-v1";

if (location.search.includes("clear=1")) {
  localStorage.removeItem(STORAGE_KEY);
  history.replaceState(null, "", location.pathname);
}

const state = loadState();
let activeView = "summary";

const views = [
  ["summary", "1040 Summary"],
  ["ordinary", "Income Forms"],
  ["investments", "Investments"],
  ["adjustments", "Adjustments"],
  ["schedule1a", "Schedule 1-A"],
  ["schedulec", "Schedule C"],
  ["schedulee", "Schedule E"],
  ["passthrough", "Passthrough"],
  ["exchange", "1031 Exchange"],
  ["scorp", "S Corp"],
  ["review", "Review Output"],
];

function freshState() {
  return {
    meta: {
      taxpayer: "",
      spouse: "",
      taxYear: new Date().getFullYear() - 1,
      preparer: "",
      returnType: "1040",
      filingStatus: "Single",
      states: "",
      nonresident: "No",
      itemizedOnReturn: "No",
      notes: "",
      priorIncome: 0,
      priorAgi: 0,
      priorTax: 0,
      priorRefundDue: 0,
    },
    dependents: { under17: 0, over17: 0, aoc: 0, eitc: 0, ctc: 0, cdcc: 0 },
    carryovers: { qbiLosses: 0, foreignTaxCredit: 0, stcl: 0, ltcl: 0, pal8582: 0, sec1231: 0, otherCredits: 0 },
    w2: { taxpayer: rows(5, w2Row), spouse: rows(5, w2Row) },
    interestDividends: rows(8, () => ({ taxYear: "", ssConfirmed: false, interest: 0, taxExempt: 0, ordinaryDiv: 0, qualifiedDiv: 0, capitalGain: 0, sec199: 0, foreignTax: 0 })),
    ira: rows(4, () => retirementRow()),
    pensions: rows(4, () => retirementRow()),
    unemployment: { amount: 0, fedWithheld: 0, stateWithheld: 0 },
    otherIncome: rows(4, () => ({ description: "", amount: 0, withholding: 0 })),
    hsa: { taxpayer1099: 0, spouse1099: 0, taxpayer5498: 0, spouse5498: 0, taxpayerW2CodeW: 0, spouseW2CodeW: 0, taxpayerSingle: false, taxpayerFamily: false, spouseSingle: false, spouseFamily: false },
    socialSecurity: rows(3, () => ({ taxYear: "", ssConfirmed: false, box5: 0, fedWithheld: 0 })),
    investments: {
      codes: Object.fromEntries(["A", "B", "C", "D", "E", "F"].map((code) => [code, rows(4, () => dispositionRow(code))])),
      carryovers: { stcl: 0, ltcl: 0 },
      businessProperty: { proceeds: 0, cost: 0, depreciation: 0, mainHome: false },
      section1256: { box11: 0 },
    },
    adjustments: {
      educator: 0,
      hsaDeduction: 0,
      earlyWithdrawalPenalty: 0,
      alimony: 0,
      studentLoanInterest: 0,
      iraDeduction: 0,
      medical: 0,
      realEstateTaxes: 0,
      personalPropertyTaxes: 0,
      stateIncomeTaxWithheld: 0,
      otherItemized: rows(4, () => ({ description: "", amount: 0 })),
      mortgage1098: rows(3, () => ({ label: "", interest: 0 })),
      points: 0,
      mortgageLoanAmount: 750000,
    },
    schedule1a: { tipsW2: 0, tipsSelfEmployed: 0, overtimePaystub: 0, overtime1099: 0 },
    scheduleC: rows(4, (_, i) => businessRow(i + 1)),
    scheduleE: rows(6, (_, i) => rentalRow(i + 1)),
    passthrough: {
      partnerships: rows(6, (_, i) => k1Row(`1065 #${i + 1}`)),
      sCorps: rows(6, (_, i) => k1Row(`1120-S #${i + 1}`)),
    },
    exchange1031: {
      saleProperty: "",
      purchaseProperty: "",
      saleDate: "",
      identificationDate: "",
      closingDate: "",
      sec168Present: false,
      depreciationElection: false,
      salePrice: 0,
      sellerCredits: 0,
      commissions: 0,
      payoff: 0,
      exchangeCosts: 0,
      oldBasis: 0,
      priorDepreciation: 0,
      purchasePrice: 0,
      buyerCredits: 0,
      newMortgage: 0,
      incomingFunds: 0,
      notes: "",
    },
    scorp: {
      income: rowsFrom(["Gross Receipts", "Returns/Allowances", "COGS", "Net gain (loss) 4797", "Other income"], sCorpLine),
      expenses: rowsFrom(["Officer Compensation", "Salaries & Wages", "Depreciation", "Meals (Entertainment)", "Taxes & Licenses", "Interest Expense", "Other Deductions"], sCorpLine),
      balance: rowsFrom(["Cash", "Accounts Receivable", "Fixed Assets (Cost)", "Accum. Depreciation", "Other assets", "Accounts Payable", "Shareholder Loans", "Other liabilities", "Capital Stock", "APIC", "Retained Earnings", "Adjustment to equity"], sCorpLine),
      m1: rowsFrom(["Federal Income Tax", "Excess Meals", "Tax Deprec. > Book", "Other adjustments"], sCorpLine),
      m2: { beginningAaa: 0, otherIncome: 0, distributions: 0, otherLoss: 0, nondeductible: 0 },
      checklist: {
        interview: false,
        priorYear: false,
        serviceExclusions: false,
        reasonableComp: false,
        depreciation: false,
        ajes: false,
        workpapers: false,
        k1s7203: false,
        basisCapital: false,
        credits: false,
        stateAdjustments: false,
        requiredStates: false,
      },
    },
    payments: { federalEst: [0, 0, 0, 0], stateEst: [0, 0, 0, 0], other: 0 },
  };
}

function rows(count, factory) {
  return Array.from({ length: count }, (_, i) => factory(i));
}

function rowsFrom(labels, factory) {
  return labels.map((label) => factory(label));
}

function w2Row() {
  return { taxYear: "", ssConfirmed: false, box1: 0, box2: 0, box4: 0, box6: 0, box10: 0, st1Wages: 0, st1Withheld: 0, st2Wages: 0, st2Withheld: 0, st3Wages: 0, st3Withheld: 0, st4Wages: 0, st4Withheld: 0, st5Wages: 0, st5Withheld: 0, overtime: 0 };
}

function retirementRow() {
  return { taxYear: "", ssConfirmed: false, gross: 0, taxable: 0, fedWithheld: 0, stateWithheld: 0, rollover: false };
}

function dispositionRow(code) {
  return { code, taxYear: "", ssConfirmed: false, proceeds: 0, basis: 0, disallowedWash: 0 };
}

function businessRow(index) {
  return {
    name: `Sch. C #${index}`,
    nec1: 0,
    nec2: 0,
    nec3: 0,
    k1099: 0,
    misc1099: 0,
    otherIncome: 0,
    returns: 0,
    inventoryStart: 0,
    purchases: 0,
    labor: 0,
    suppliesInventory: 0,
    otherCogs: 0,
    inventoryEnd: 0,
    businessMiles: 0,
    personalMiles: 0,
    otherMiles: 0,
    standardHomeOffice: false,
    form8829: 0,
    selectedHomeOffice: 0,
    expenses: expenseObject(["advertising", "commissions", "contractLabor", "depletion", "employeeBenefits", "insurance", "interest", "legal", "meals", "office", "pension", "rent", "repairs", "supplies", "taxes", "travel", "utilities", "wages"]),
    otherExpenses: rows(8, () => ({ description: "", amount: 0 })),
    depreciation: rows(4, () => ({ description: "", cost: 0, percent: 0 })),
  };
}

function rentalRow(index) {
  return {
    name: `Property #${index}`,
    rent: 0,
    royalties: 0,
    expenses: expenseObject(["advertising", "auto", "cleaning", "commissions", "insurance", "legal", "management", "mortgageInterest", "repairs", "supplies", "taxes", "utilities", "other", "depreciation"]),
    otherExpenses: rows(4, () => ({ description: "", amount: 0 })),
    improvements: 0,
    land: 0,
    depreciation: 0,
    otherDepreciation: 0,
  };
}

function k1Row(name) {
  return { name, ordinary: 0, netRental: 0, guaranteed: 0, interest: 0, ordinaryDiv: 0, qualifiedDiv: 0, royalties: 0, stcg: 0, ltcg: 0, sec1231: 0, deductions: 0, qbi: 0 };
}

function sCorpLine(label) {
  return { label, book: 0, adjustment: 0 };
}

function expenseObject(keys) {
  return Object.fromEntries(keys.map((key) => [key, 0]));
}

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return saved ? mergeDeep(freshState(), saved) : freshState();
  } catch {
    return freshState();
  }
}

function mergeDeep(base, saved) {
  if (Array.isArray(base)) return Array.isArray(saved) ? saved.map((item, i) => mergeDeep(base[i] ?? item, item)) : base;
  if (!base || typeof base !== "object") return saved ?? base;
  const out = { ...base };
  for (const key of Object.keys(saved || {})) out[key] = mergeDeep(base[key], saved[key]);
  return out;
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function n(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function sum(items, getter = (x) => x) {
  return items.reduce((total, item) => total + n(getter(item)), 0);
}

function calc() {
  const wages = sum([...state.w2.taxpayer, ...state.w2.spouse], (r) => r.box1);
  const w2Fed = sum([...state.w2.taxpayer, ...state.w2.spouse], (r) => r.box2);
  const w2State = sum([...state.w2.taxpayer, ...state.w2.spouse], stateWithholding);
  const box4Taxpayer = sum(state.w2.taxpayer, (r) => r.box4);
  const box4Spouse = sum(state.w2.spouse, (r) => r.box4);
  const interest = sum(state.interestDividends, (r) => r.interest);
  const taxExemptInterest = sum(state.interestDividends, (r) => r.taxExempt);
  const ordinaryDividends = sum(state.interestDividends, (r) => r.ordinaryDiv);
  const qualifiedDividends = sum(state.interestDividends, (r) => r.qualifiedDiv);
  const capGainDividends = sum(state.interestDividends, (r) => r.capitalGain);
  const sec199Dividends = sum(state.interestDividends, (r) => r.sec199);
  const foreignTax = sum(state.interestDividends, (r) => r.foreignTax) + n(state.carryovers.foreignTaxCredit);
  const iraGross = sum(state.ira, (r) => r.gross);
  const iraTaxable = sum(state.ira, (r) => r.taxable);
  const pensionGross = sum(state.pensions, (r) => r.gross);
  const pensionTaxable = sum(state.pensions, (r) => r.taxable);
  const retirementFed = sum([...state.ira, ...state.pensions], (r) => r.fedWithheld);
  const retirementState = sum([...state.ira, ...state.pensions], (r) => r.stateWithheld);
  const ssGross = sum(state.socialSecurity, (r) => r.box5);
  const ssFed = sum(state.socialSecurity, (r) => r.fedWithheld);
  const otherIncome = n(state.unemployment.amount) + sum(state.otherIncome, (r) => r.amount);
  const otherWithholding = n(state.unemployment.fedWithheld) + sum(state.otherIncome, (r) => r.withholding);
  const capitalGain = calcCapitalGain();
  const schCNet = sum(state.scheduleC, businessNet);
  const schENet = sum(state.scheduleE, rentalNet);
  const k1 = calcK1();
  const ssTaxable = taxableSocialSecurity(ssGross, wages + interest + ordinaryDividends + iraTaxable + pensionTaxable + capitalGain + otherIncome + schCNet + schENet + k1.totalIncome);
  const adjustments = calcAdjustments();
  const totalIncome = wages + interest + ordinaryDividends + iraTaxable + pensionTaxable + ssTaxable + capitalGain + otherIncome + schCNet + schENet + k1.totalIncome;
  const agi = totalIncome - adjustments.totalAdjustments;
  const itemized = calcItemized(agi);
  const qbiIncome = Math.max(0, schCNet + k1.qbi + sec199Dividends - n(state.carryovers.qbiLosses));
  const qbiDeduction = Math.max(0, qbiIncome * 0.2);
  const schedule1a = calcSchedule1A(agi);
  const federalWithholding = w2Fed + retirementFed + ssFed + otherWithholding;
  const stateWithheld = w2State + retirementState + n(state.unemployment.stateWithheld);
  const payments = federalWithholding + sum(state.payments.federalEst) + n(state.payments.other);
  const estTax = estimateTaxableIncomeTax(Math.max(0, agi - itemized.total - qbiDeduction - schedule1a.total));
  return { wages, w2Fed, w2State, box4Taxpayer, box4Spouse, interest, taxExemptInterest, ordinaryDividends, qualifiedDividends, capGainDividends, sec199Dividends, foreignTax, iraGross, iraTaxable, pensionGross, pensionTaxable, retirementFed, retirementState, ssGross, ssTaxable, ssFed, otherIncome, otherWithholding, capitalGain, schCNet, schENet, k1, adjustments, totalIncome, agi, itemized, qbiIncome, qbiDeduction, schedule1a, federalWithholding, stateWithheld, payments, estTax, refundDue: payments - estTax };
}

function stateWithholding(r) {
  return n(r.st1Withheld) + n(r.st2Withheld) + n(r.st3Withheld) + n(r.st4Withheld) + n(r.st5Withheld);
}

function calcCapitalGain() {
  let total = n(state.investments.carryovers.stcl) + n(state.investments.carryovers.ltcl);
  for (const rows of Object.values(state.investments.codes)) {
    total += sum(rows, (r) => n(r.proceeds) - n(r.basis) - n(r.disallowedWash));
  }
  const business = n(state.investments.businessProperty.proceeds) - n(state.investments.businessProperty.cost) + n(state.investments.businessProperty.depreciation);
  const sec1256 = n(state.investments.section1256.box11);
  return total + business + sec1256;
}

function taxableSocialSecurity(gross, otherIncome) {
  if (!gross) return 0;
  const status = state.meta.filingStatus;
  const base = status === "MFJ" ? 32000 : 25000;
  const plus = status === "MFJ" ? 12000 : 9000;
  const provisional = otherIncome + gross * 0.5;
  const tier1 = Math.max(0, Math.min(provisional - base, plus) * 0.5);
  const tier2 = Math.max(0, provisional - base - plus) * 0.85;
  return Math.min(gross * 0.85, tier1 + tier2);
}

function calcAdjustments() {
  const hsa = n(state.adjustments.hsaDeduction);
  const studentLoan = Math.min(2500, n(state.adjustments.studentLoanInterest));
  const totalAdjustments = n(state.adjustments.educator) + hsa + n(state.adjustments.earlyWithdrawalPenalty) + n(state.adjustments.alimony) + studentLoan + n(state.adjustments.iraDeduction);
  return { hsa, studentLoan, totalAdjustments };
}

function calcItemized(agi) {
  const medical = Math.max(0, n(state.adjustments.medical) - agi * 0.075);
  const taxesPaid = n(state.adjustments.realEstateTaxes) + n(state.adjustments.personalPropertyTaxes) + n(state.adjustments.stateIncomeTaxWithheld);
  const salt = Math.min(40000, taxesPaid);
  const mortgageTotal = sum(state.adjustments.mortgage1098, (r) => r.interest) + n(state.adjustments.points);
  const ratio = n(state.adjustments.mortgageLoanAmount) > 750000 ? 750000 / n(state.adjustments.mortgageLoanAmount) : 1;
  const mortgage = mortgageTotal * ratio;
  const other = sum(state.adjustments.otherItemized, (r) => r.amount);
  return { medical, salt, mortgage, other, total: medical + salt + mortgage + other };
}

function calcSchedule1A(agi) {
  const status = state.meta.filingStatus;
  const mfj = status === "MFJ";
  const tipLimit = Math.min(n(state.schedule1a.tipsW2) + n(state.schedule1a.tipsSelfEmployed), 25000);
  const overtimeLimit = mfj ? 25000 : 12500;
  const overtime = Math.min(sum([...state.w2.taxpayer, ...state.w2.spouse], (r) => r.overtime) + n(state.schedule1a.overtimePaystub) + n(state.schedule1a.overtime1099), overtimeLimit);
  const threshold = mfj ? 300000 : 150000;
  const reduction = Math.max(0, Math.floor((agi - threshold) / 1000) * 100);
  const seniorThreshold = mfj ? 150000 : 75000;
  const seniorBase = 6000;
  const seniorReduction = Math.max(0, (agi - seniorThreshold) * 0.06);
  const tips = Math.max(0, tipLimit - reduction);
  const overtimeDeduction = Math.max(0, overtime - reduction);
  const senior = Math.max(0, seniorBase - seniorReduction);
  return { tips, overtime: overtimeDeduction, senior, total: tips + overtimeDeduction + senior };
}

function businessNet(b) {
  const income = n(b.nec1) + n(b.nec2) + n(b.nec3) + n(b.k1099) + n(b.misc1099) + n(b.otherIncome);
  const cogs = n(b.inventoryStart) + n(b.purchases) + n(b.labor) + n(b.suppliesInventory) + n(b.otherCogs) - n(b.inventoryEnd);
  const gross = income - cogs - n(b.returns);
  const mileage = n(b.businessMiles) * 0.7;
  const homeOffice = b.standardHomeOffice ? 1500 : n(b.form8829 || b.selectedHomeOffice);
  const other = sum(Object.values(b.expenses)) + sum(b.otherExpenses, (r) => r.amount);
  const depreciation = sum(b.depreciation, (r) => n(r.cost) * n(r.percent));
  return gross - mileage - homeOffice - other - depreciation;
}

function rentalNet(r) {
  return n(r.rent) + n(r.royalties) - sum(Object.values(r.expenses)) - sum(r.otherExpenses, (x) => x.amount) - n(r.depreciation) - n(r.otherDepreciation);
}

function calcK1() {
  const all = [...state.passthrough.partnerships, ...state.passthrough.sCorps];
  const totalIncome = sum(all, (k) => n(k.ordinary) + n(k.netRental) + n(k.guaranteed) + n(k.interest) + n(k.ordinaryDiv) + n(k.royalties) + n(k.stcg) + n(k.ltcg) + n(k.sec1231) - n(k.deductions));
  const qbi = sum(all, (k) => k.qbi);
  return { totalIncome, qbi, ordinary: sum(all, (k) => k.ordinary), rental: sum(all, (k) => k.netRental), stcg: sum(all, (k) => k.stcg), ltcg: sum(all, (k) => k.ltcg) };
}

function estimateTaxableIncomeTax(taxable) {
  return taxable * 0.18;
}

function issues(c) {
  const found = [];
  const communityStates = ["Arizona", "California", "Idaho", "Louisiana", "Nevada", "New Mexico", "Texas", "Washington", "Wisconsin"];
  if (state.meta.filingStatus === "MFS" && communityStates.some((s) => state.meta.states.includes(s))) found.push(["danger", "MFS return includes a community property state. Review out-of-scope/community-property treatment."]);
  if (state.meta.nonresident === "Yes") found.push(["danger", "Taxpayer or spouse is marked nonresident. Review residency and state filing positions."]);
  if (state.meta.itemizedOnReturn === "Yes" && c.itemized.total === 0) found.push(["warning", "Return is marked itemized, but the itemized deduction inputs currently total zero."]);
  if (c.box4Taxpayer > 10918) found.push(["warning", `Taxpayer Social Security withholding exceeds the spreadsheet checkpoint by ${money.format(c.box4Taxpayer - 10918)}.`]);
  if (c.box4Spouse > 10918) found.push(["warning", `Spouse Social Security withholding exceeds the spreadsheet checkpoint by ${money.format(c.box4Spouse - 10918)}.`]);
  if (c.schENet < 0 && c.agi > 150000) found.push(["warning", "Schedule E shows a passive loss and AGI is over the spreadsheet threshold. Review PAL limitation/Form 8582."]);
  if (state.exchange1031.saleProperty || state.exchange1031.purchaseProperty) {
    if (!state.exchange1031.sec168Present) found.push(["warning", "1031 exchange entered without Sec. 1.168(i)(6)(i) compliance checked."]);
    if (!state.exchange1031.identificationDate || !state.exchange1031.closingDate) found.push(["warning", "1031 exchange dates are incomplete. Confirm ID and closing deadlines."]);
  }
  const scorpMissing = Object.values(state.scorp.checklist).filter((x) => !x).length;
  if (scorpMissing < Object.values(state.scorp.checklist).length && scorpMissing > 0) found.push(["warning", `${scorpMissing} S-corp checklist items remain unchecked.`]);
  if (!found.length) found.push(["ok", "No automatic issue flags based on the current inputs."]);
  return found;
}

function render() {
  const c = calc();
  document.getElementById("app").innerHTML = `
    <div class="app-shell">
      <aside class="sidebar">
        <div class="brand">
          <h1>Tax Return Review</h1>
          <p>Spreadsheet-based reviewer workspace</p>
        </div>
        ${views.map(([id, label]) => `<button class="nav-button ${activeView === id ? "active" : ""}" data-view="${id}"><span>${label}</span><span class="nav-count">${navCount(id, c)}</span></button>`).join("")}
      </aside>
      <main class="main">
        <div class="topbar">
          <h2>${views.find(([id]) => id === activeView)[1]}</h2>
          <div class="actions">
            <button data-action="save">Save</button>
            <button data-action="export">Export JSON</button>
            <button data-action="import">Import JSON</button>
            <button data-action="reset">Reset</button>
            <button data-action="print" class="primary">Print Summary</button>
            <input class="file-input" id="import-file" type="file" accept="application/json" />
          </div>
        </div>
        <div class="content">
          ${summaryMetrics(c)}
          ${renderView(activeView, c)}
        </div>
      </main>
    </div>`;
  bind();
}

function navCount(id, c) {
  const map = {
    ordinary: money.format(c.wages + c.interest + c.ordinaryDividends + c.iraTaxable + c.pensionTaxable + c.ssTaxable + c.otherIncome),
    investments: money.format(c.capitalGain),
    adjustments: money.format(c.adjustments.totalAdjustments + c.itemized.total),
    schedulec: money.format(c.schCNet),
    schedulee: money.format(c.schENet),
    passthrough: money.format(c.k1.totalIncome),
    review: issues(c).length,
  };
  return map[id] || "";
}

function summaryMetrics(c) {
  return `<div class="summary-grid">
    ${metric("Total income", c.totalIncome)}
    ${metric("AGI", c.agi)}
    ${metric("Itemized deductions", c.itemized.total)}
    ${metric("Est. refund / due", c.refundDue)}
  </div>`;
}

function metric(label, value) {
  return `<div class="metric"><span>${label}</span><strong>${money.format(value)}</strong></div>`;
}

function renderView(id, c) {
  return ({
    summary: renderSummary(c),
    ordinary: renderOrdinary(),
    investments: renderInvestments(c),
    adjustments: renderAdjustments(c),
    schedule1a: renderSchedule1A(c),
    schedulec: renderScheduleC(c),
    schedulee: renderScheduleE(c),
    passthrough: renderPassthrough(c),
    exchange: renderExchange(c),
    scorp: renderSCorp(c),
    review: renderReview(c),
  })[id];
}

function section(title, body, note = "") {
  return `<section class="section-band"><div class="section-head"><h3>${title}</h3>${note ? `<span class="mini">${note}</span>` : ""}</div><div class="section-body">${body}</div></section>`;
}

function renderSummary(c) {
  return [
    section("Return basics", grid([
      field("Taxpayer", "meta.taxpayer"),
      field("Spouse", "meta.spouse"),
      field("Tax year", "meta.taxYear", "number"),
      selectField("Filing status", "meta.filingStatus", ["Single", "MFJ", "MFS", "HOH", "QQS"]),
      field("State(s)", "meta.states"),
      selectField("Taxpayer or spouse NR", "meta.nonresident", ["No", "Yes"]),
      selectField("Itemized on return", "meta.itemizedOnReturn", ["No", "Yes"]),
      field("Preparer/reviewer", "meta.preparer"),
      field("Prior total income", "meta.priorIncome", "number"),
      field("Prior AGI", "meta.priorAgi", "number"),
      field("Prior tax", "meta.priorTax", "number"),
      field("Prior refund / due", "meta.priorRefundDue", "number"),
    ]) + grid([textarea("Review notes", "meta.notes")])),
    section("1040 rollup", summaryTable(c)),
    section("Carryovers", grid([
      field("QBI losses", "carryovers.qbiLosses", "number"),
      field("Foreign taxes paid credit", "carryovers.foreignTaxCredit", "number"),
      field("STCL carryover", "carryovers.stcl", "number"),
      field("LTCL carryover", "carryovers.ltcl", "number"),
      field("Form 8582 unallowed PL", "carryovers.pal8582", "number"),
      field("Sec. 1231 carryover losses", "carryovers.sec1231", "number"),
      field("Other carryover credits", "carryovers.otherCredits", "number"),
    ])),
    section("Automatic issue flags", renderIssues(c)),
  ].join("");
}

function summaryTable(c) {
  const rows = [
    ["Wages", c.wages], ["Tax-exempt interest", c.taxExemptInterest], ["Taxable interest", c.interest], ["Ordinary dividends", c.ordinaryDividends], ["Qualified dividends", c.qualifiedDividends], ["IRA taxable", c.iraTaxable], ["Pension taxable", c.pensionTaxable], ["Social Security taxable", c.ssTaxable], ["Capital gains", c.capitalGain], ["Other income", c.otherIncome], ["Schedule C", c.schCNet], ["Schedule E", c.schENet], ["Passthrough income", c.k1.totalIncome], ["Adjustments", -c.adjustments.totalAdjustments], ["AGI", c.agi], ["Itemized deductions", c.itemized.total], ["QBI deduction", c.qbiDeduction], ["Schedule 1-A deductions", c.schedule1a.total], ["Federal withholding/payments", c.payments], ["Estimated tax", c.estTax], ["Refund (due)", c.refundDue],
  ];
  return `<div class="table-wrap"><table><thead><tr><th>Item</th><th>Current year</th><th>Prior year / checkpoint</th></tr></thead><tbody>${rows.map(([label, value]) => `<tr><td>${label}</td><td>${money.format(value)}</td><td>${priorCell(label, value)}</td></tr>`).join("")}</tbody></table></div>`;
}

function priorCell(label, value) {
  const priorMap = { "AGI": state.meta.priorAgi, "Total income": state.meta.priorIncome, "Estimated tax": state.meta.priorTax, "Refund (due)": state.meta.priorRefundDue };
  if (!(label in priorMap)) return "";
  const prior = n(priorMap[label]);
  const diff = prior ? (value - prior) / Math.abs(prior) : "";
  return `${money.format(prior)} ${diff === "" ? "" : `(${(diff * 100).toFixed(1)}%)`}`;
}

function renderOrdinary() {
  return [
    section("Taxpayer W-2s", table("w2.taxpayer", ["taxYear", "ssConfirmed", "box1", "box2", "box4", "box6", "box10", "st1Wages", "st1Withheld", "st2Wages", "st2Withheld", "st3Wages", "st3Withheld", "st4Wages", "st4Withheld", "st5Wages", "st5Withheld", "overtime"])),
    section("Spouse W-2s", table("w2.spouse", ["taxYear", "ssConfirmed", "box1", "box2", "box4", "box6", "box10", "st1Wages", "st1Withheld", "st2Wages", "st2Withheld", "st3Wages", "st3Withheld", "st4Wages", "st4Withheld", "st5Wages", "st5Withheld", "overtime"])),
    section("Interest and dividends", table("interestDividends", ["taxYear", "ssConfirmed", "interest", "taxExempt", "ordinaryDiv", "qualifiedDiv", "capitalGain", "sec199", "foreignTax"])),
    section("IRA distributions", table("ira", ["taxYear", "ssConfirmed", "gross", "taxable", "fedWithheld", "stateWithheld", "rollover"])),
    section("Pensions and annuities", table("pensions", ["taxYear", "ssConfirmed", "gross", "taxable", "fedWithheld", "stateWithheld", "rollover"])),
    section("Other income, HSA, Social Security", grid([
      field("Unemployment", "unemployment.amount", "number"),
      field("Unemployment federal withholding", "unemployment.fedWithheld", "number"),
      field("Unemployment state withholding", "unemployment.stateWithheld", "number"),
      field("Taxpayer HSA 1099-HSA", "hsa.taxpayer1099", "number"),
      field("Spouse HSA 1099-HSA", "hsa.spouse1099", "number"),
      field("Taxpayer W-2 code W", "hsa.taxpayerW2CodeW", "number"),
      field("Spouse W-2 code W", "hsa.spouseW2CodeW", "number"),
    ]) + table("socialSecurity", ["taxYear", "ssConfirmed", "box5", "fedWithheld"]) + table("otherIncome", ["description", "amount", "withholding"])),
  ].join("");
}

function renderInvestments(c) {
  return Object.keys(state.investments.codes).map((code) => section(`Code ${code} dispositions`, table(`investments.codes.${code}`, ["taxYear", "ssConfirmed", "proceeds", "basis", "disallowedWash"]), `Gain/loss included in capital gains`)).join("") +
    section("Carryovers and other dispositions", grid([
      field("STCL carryover", "investments.carryovers.stcl", "number"),
      field("LTCL carryover", "investments.carryovers.ltcl", "number"),
      field("Business property proceeds", "investments.businessProperty.proceeds", "number"),
      field("Business property cost + expenses", "investments.businessProperty.cost", "number"),
      field("Depreciation", "investments.businessProperty.depreciation", "number"),
      checkbox("Main home", "investments.businessProperty.mainHome"),
      field("Sec. 1256 box 11", "investments.section1256.box11", "number"),
    ]), `Capital gains: ${money.format(c.capitalGain)}`);
}

function renderAdjustments(c) {
  return [
    section("Adjustments to income", grid([
      field("Educator expenses", "adjustments.educator", "number"),
      field("HSA deduction", "adjustments.hsaDeduction", "number"),
      field("Penalty on early withdrawal", "adjustments.earlyWithdrawalPenalty", "number"),
      field("Alimony paid", "adjustments.alimony", "number"),
      field("Student loan interest", "adjustments.studentLoanInterest", "number"),
      field("IRA deduction / other", "adjustments.iraDeduction", "number"),
    ]), `Total adjustments: ${money.format(c.adjustments.totalAdjustments)}`),
    section("Itemized deductions", grid([
      field("Medical expenses", "adjustments.medical", "number"),
      field("Real estate taxes paid", "adjustments.realEstateTaxes", "number"),
      field("Personal property taxes paid", "adjustments.personalPropertyTaxes", "number"),
      field("State income tax withheld", "adjustments.stateIncomeTaxWithheld", "number"),
      field("Points", "adjustments.points", "number"),
      field("Mortgage loan amount", "adjustments.mortgageLoanAmount", "number"),
    ]) + table("adjustments.mortgage1098", ["label", "interest"]) + table("adjustments.otherItemized", ["description", "amount"]), `Schedule A total: ${money.format(c.itemized.total)}`),
  ].join("");
}

function renderSchedule1A(c) {
  return section("No tax on tips, overtime, enhanced senior deduction", grid([
    field("Qualified tips W-2 box 7", "schedule1a.tipsW2", "number"),
    field("Qualified tips as self-employed", "schedule1a.tipsSelfEmployed", "number"),
    field("Overtime from paystub", "schedule1a.overtimePaystub", "number"),
    field("Qualified overtime from 1099s", "schedule1a.overtime1099", "number"),
  ]) + summaryTableMini([["Tips deduction", c.schedule1a.tips], ["Overtime deduction", c.schedule1a.overtime], ["Enhanced senior deduction", c.schedule1a.senior], ["Total", c.schedule1a.total]]));
}

function renderScheduleC(c) {
  return state.scheduleC.map((b, i) => section(b.name, grid([
    field("Business name", `scheduleC.${i}.name`),
    field("1099-NEC #1", `scheduleC.${i}.nec1`, "number"),
    field("1099-NEC #2", `scheduleC.${i}.nec2`, "number"),
    field("1099-NEC #3", `scheduleC.${i}.nec3`, "number"),
    field("1099-K", `scheduleC.${i}.k1099`, "number"),
    field("1099-MISC", `scheduleC.${i}.misc1099`, "number"),
    field("Other income", `scheduleC.${i}.otherIncome`, "number"),
    field("Returns and allowances", `scheduleC.${i}.returns`, "number"),
    field("Starting inventory", `scheduleC.${i}.inventoryStart`, "number"),
    field("Purchases", `scheduleC.${i}.purchases`, "number"),
    field("Labor", `scheduleC.${i}.labor`, "number"),
    field("Ending inventory", `scheduleC.${i}.inventoryEnd`, "number"),
    field("Business mileage", `scheduleC.${i}.businessMiles`, "number"),
    field("Form 8829", `scheduleC.${i}.form8829`, "number"),
    checkbox("Standard home office", `scheduleC.${i}.standardHomeOffice`),
  ]) + expenseGrid(`scheduleC.${i}.expenses`) + table(`scheduleC.${i}.otherExpenses`, ["description", "amount"]) + table(`scheduleC.${i}.depreciation`, ["description", "cost", "percent"]), `Net: ${money.format(businessNet(b))}`)).join("");
}

function renderScheduleE(c) {
  return state.scheduleE.map((r, i) => section(r.name, grid([
    field("Property name", `scheduleE.${i}.name`),
    field("Rent", `scheduleE.${i}.rent`, "number"),
    field("Royalties", `scheduleE.${i}.royalties`, "number"),
    field("Improvements", `scheduleE.${i}.improvements`, "number"),
    field("Land", `scheduleE.${i}.land`, "number"),
    field("Current depreciation", `scheduleE.${i}.depreciation`, "number"),
    field("Other depreciation", `scheduleE.${i}.otherDepreciation`, "number"),
  ]) + expenseGrid(`scheduleE.${i}.expenses`) + table(`scheduleE.${i}.otherExpenses`, ["description", "amount"]), `Net: ${money.format(rentalNet(r))}`)).join("");
}

function renderPassthrough(c) {
  return [
    section("Partnership K-1s (1065)", table("passthrough.partnerships", ["name", "ordinary", "netRental", "guaranteed", "interest", "ordinaryDiv", "qualifiedDiv", "royalties", "stcg", "ltcg", "sec1231", "deductions", "qbi"])),
    section("S corporation K-1s (1120-S)", table("passthrough.sCorps", ["name", "ordinary", "netRental", "interest", "ordinaryDiv", "qualifiedDiv", "royalties", "stcg", "ltcg", "sec1231", "deductions", "qbi"])),
    section("Schedule E Page II totals", summaryTableMini([["Ordinary income", c.k1.ordinary], ["Net rental", c.k1.rental], ["Short-term capital gain", c.k1.stcg], ["Long-term capital gain", c.k1.ltcg], ["QBI", c.k1.qbi], ["Total passthrough income", c.k1.totalIncome]])),
  ].join("");
}

function renderExchange(c) {
  const gain = n(state.exchange1031.salePrice) + n(state.exchange1031.sellerCredits) + n(state.exchange1031.commissions) + n(state.exchange1031.payoff) - n(state.exchange1031.oldBasis) + n(state.exchange1031.priorDepreciation);
  const purchaseFunding = n(state.exchange1031.purchasePrice) + n(state.exchange1031.buyerCredits) - n(state.exchange1031.newMortgage) - n(state.exchange1031.incomingFunds);
  return section("1031 exchange review", grid([
    field("Sale property", "exchange1031.saleProperty"),
    field("Purchase property", "exchange1031.purchaseProperty"),
    field("Sale date", "exchange1031.saleDate", "date"),
    field("ID date", "exchange1031.identificationDate", "date"),
    field("Closing date", "exchange1031.closingDate", "date"),
    checkbox("Sec. 1.168(i)(6)(i) present", "exchange1031.sec168Present"),
    checkbox("Depreciation election indicated", "exchange1031.depreciationElection"),
    field("Sales price / 1099-S", "exchange1031.salePrice", "number"),
    field("Seller credits", "exchange1031.sellerCredits", "number"),
    field("Broker commissions", "exchange1031.commissions", "number"),
    field("Loan payoff", "exchange1031.payoff", "number"),
    field("Outside exchange costs", "exchange1031.exchangeCosts", "number"),
    field("Old basis", "exchange1031.oldBasis", "number"),
    field("Prior depreciation", "exchange1031.priorDepreciation", "number"),
    field("Purchase price", "exchange1031.purchasePrice", "number"),
    field("Buyer credits", "exchange1031.buyerCredits", "number"),
    field("New mortgage", "exchange1031.newMortgage", "number"),
    field("Incoming exchange funds", "exchange1031.incomingFunds", "number"),
    textarea("Exchange notes", "exchange1031.notes"),
  ]) + summaryTableMini([["Preliminary sale gain checkpoint", gain], ["Purchase funding difference", purchaseFunding]]));
}

function renderSCorp(c) {
  const totalIncome = sum(state.scorp.income, (r) => n(r.book) + n(r.adjustment));
  const totalExpenses = sum(state.scorp.expenses, (r) => n(r.book) + n(r.adjustment));
  const ordinary = totalIncome - totalExpenses;
  const taxable = ordinary + sum(state.scorp.m1, (r) => n(r.book) + n(r.adjustment));
  const totalAssets = sum(state.scorp.balance.slice(0, 5), (r) => n(r.book) + n(r.adjustment));
  const totalLiabEquity = sum(state.scorp.balance.slice(5), (r) => n(r.book) + n(r.adjustment));
  const aaaEnd = n(state.scorp.m2.beginningAaa) + ordinary + n(state.scorp.m2.otherIncome) - n(state.scorp.m2.distributions) - n(state.scorp.m2.otherLoss) - n(state.scorp.m2.nondeductible);
  return [
    section("P&L income", table("scorp.income", ["label", "book", "adjustment"]), `Total income: ${money.format(totalIncome)}`),
    section("P&L expenses", table("scorp.expenses", ["label", "book", "adjustment"]), `Ordinary business income: ${money.format(ordinary)}`),
    section("Balance sheet", table("scorp.balance", ["label", "book", "adjustment"]), `Assets ${money.format(totalAssets)} / Liab + equity ${money.format(totalLiabEquity)}`),
    section("M-1 and M-2", table("scorp.m1", ["label", "book", "adjustment"]) + grid([
      field("AAA beginning balance", "scorp.m2.beginningAaa", "number"),
      field("Other income items", "scorp.m2.otherIncome", "number"),
      field("Distributions", "scorp.m2.distributions", "number"),
      field("Other loss items", "scorp.m2.otherLoss", "number"),
      field("Nondeductible expenses", "scorp.m2.nondeductible", "number"),
    ]) + summaryTableMini([["Taxable income", taxable], ["AAA end balance", aaaEnd]])),
    section("Compliance checklist", checklist("scorp.checklist", {
      interview: "Interview tab, stage, Fed Info worksheet, errors",
      priorYear: "Prior-year return",
      serviceExclusions: "Identify service exclusions",
      reasonableComp: "Reasonable compensation / no W-2s for owners",
      depreciation: "Depreciation review / Schedule uploaded",
      ajes: "AJEs review",
      workpapers: "Workpapers review",
      k1s7203: "K-1s review / Form 7203",
      basisCapital: "Basis and capital review",
      credits: "Federal tax credits",
      stateAdjustments: "State adjustments",
      requiredStates: "Required state returns",
    })),
  ].join("");
}

function renderReview(c) {
  return [
    section("Issue flags", renderIssues(c)),
    section("Reviewer summary", `<div class="review-output">${escapeHtml(reviewText(c))}</div>`),
  ].join("");
}

function renderIssues(c) {
  return `<div class="issue-list">${issues(c).map(([kind, text]) => `<div class="issue ${kind === "danger" ? "danger" : kind === "ok" ? "ok" : ""}">${text}</div>`).join("")}</div>`;
}

function reviewText(c) {
  return [
    `Tax Return Review - ${state.meta.taxYear}`,
    `Taxpayer: ${state.meta.taxpayer || "(not entered)"}`,
    `Filing status: ${state.meta.filingStatus}`,
    `States: ${state.meta.states || "(none entered)"}`,
    "",
    "Income Summary",
    `  Wages: ${money.format(c.wages)}`,
    `  Interest/dividends: ${money.format(c.interest + c.ordinaryDividends)}`,
    `  Retirement taxable: ${money.format(c.iraTaxable + c.pensionTaxable)}`,
    `  Social Security taxable: ${money.format(c.ssTaxable)} of ${money.format(c.ssGross)}`,
    `  Capital gains: ${money.format(c.capitalGain)}`,
    `  Schedule C: ${money.format(c.schCNet)}`,
    `  Schedule E: ${money.format(c.schENet)}`,
    `  Passthrough: ${money.format(c.k1.totalIncome)}`,
    `  Total income: ${money.format(c.totalIncome)}`,
    `  AGI: ${money.format(c.agi)}`,
    "",
    "Deductions and Payments",
    `  Adjustments: ${money.format(c.adjustments.totalAdjustments)}`,
    `  Itemized deductions: ${money.format(c.itemized.total)}`,
    `  QBI deduction: ${money.format(c.qbiDeduction)}`,
    `  Schedule 1-A deductions: ${money.format(c.schedule1a.total)}`,
    `  Federal withholding/payments: ${money.format(c.payments)}`,
    `  Estimated refund/(due): ${money.format(c.refundDue)}`,
    "",
    "Issues",
    ...issues(c).map(([, text]) => `  - ${text}`),
    "",
    "Reviewer notes",
    state.meta.notes || "  (none)",
  ].join("\n");
}

function grid(items) {
  return `<div class="form-grid">${items.join("")}</div>`;
}

function field(label, path, type = "text") {
  return `<div class="field"><label>${label}</label><input type="${type}" data-path="${path}" value="${escapeAttr(get(path))}" ${type === "number" ? 'step="any"' : ""}></div>`;
}

function textarea(label, path) {
  return `<div class="field" style="grid-column: 1 / -1"><label>${label}</label><textarea data-path="${path}">${escapeHtml(get(path) || "")}</textarea></div>`;
}

function selectField(label, path, options) {
  const value = get(path);
  return `<div class="field"><label>${label}</label><select data-path="${path}">${options.map((option) => `<option value="${escapeAttr(option)}" ${option === value ? "selected" : ""}>${option}</option>`).join("")}</select></div>`;
}

function checkbox(label, path) {
  return `<div class="field"><label>${label}</label><select data-path="${path}" data-boolean="true"><option value="false" ${get(path) ? "" : "selected"}>No</option><option value="true" ${get(path) ? "selected" : ""}>Yes</option></select></div>`;
}

function table(path, cols) {
  const arr = get(path);
  return `<div class="table-wrap"><table><thead><tr>${cols.map((c) => `<th>${labelize(c)}</th>`).join("")}</tr></thead><tbody>${arr.map((row, rowIndex) => `<tr>${cols.map((col) => tableCell(`${path}.${rowIndex}.${col}`, row[col])).join("")}</tr>`).join("")}</tbody></table></div>`;
}

function tableCell(path, value) {
  if (typeof value === "boolean") return `<td><select data-path="${path}" data-boolean="true"><option value="false" ${value ? "" : "selected"}>No</option><option value="true" ${value ? "selected" : ""}>Yes</option></select></td>`;
  const numeric = typeof value === "number";
  return `<td><input data-path="${path}" type="${numeric ? "number" : "text"}" ${numeric ? 'step="any"' : ""} value="${escapeAttr(value ?? "")}"></td>`;
}

function expenseGrid(path) {
  const obj = get(path);
  return grid(Object.keys(obj).map((key) => field(labelize(key), `${path}.${key}`, "number")));
}

function checklist(path, labels) {
  return grid(Object.entries(labels).map(([key, label]) => checkbox(label, `${path}.${key}`)));
}

function summaryTableMini(rows) {
  return `<div class="table-wrap"><table><tbody>${rows.map(([label, value]) => `<tr><th>${label}</th><td>${money.format(value)}</td></tr>`).join("")}</tbody></table></div>`;
}

function labelize(key) {
  return key.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase()).replace("Ss ", "SS ").replace("St", "ST").replace("Qbi", "QBI");
}

function bind() {
  document.querySelectorAll("[data-view]").forEach((button) => button.addEventListener("click", () => { activeView = button.dataset.view; render(); }));
  document.querySelectorAll("[data-path]").forEach((input) => input.addEventListener("input", updateFromInputQuietly));
  document.querySelectorAll("[data-path]").forEach((input) => input.addEventListener("change", updateFromInput));
  document.querySelector('[data-action="save"]').addEventListener("click", () => { saveState(); render(); });
  document.querySelector('[data-action="print"]').addEventListener("click", () => window.print());
  document.querySelector('[data-action="export"]').addEventListener("click", exportJson);
  document.querySelector('[data-action="import"]').addEventListener("click", () => document.getElementById("import-file").click());
  document.querySelector('[data-action="reset"]').addEventListener("click", resetReview);
  document.getElementById("import-file").addEventListener("change", importJson);
}

function updateFromInput(event) {
  const input = event.target;
  let value = input.dataset.boolean ? input.value === "true" : input.value;
  if (input.type === "number") value = n(value);
  set(input.dataset.path, value);
  saveState();
  render();
}

function updateFromInputQuietly(event) {
  const input = event.target;
  let value = input.dataset.boolean ? input.value === "true" : input.value;
  if (input.type === "number") value = n(value);
  set(input.dataset.path, value);
  saveState();
}

function get(path) {
  return path.split(".").reduce((obj, key) => obj?.[key], state);
}

function set(path, value) {
  const parts = path.split(".");
  let obj = state;
  while (parts.length > 1) obj = obj[parts.shift()];
  obj[parts[0]] = value;
}

function exportJson() {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `tax-review-${state.meta.taxYear || "return"}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

function importJson(event) {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    const imported = JSON.parse(reader.result);
    Object.assign(state, mergeDeep(freshState(), imported));
    saveState();
    render();
  };
  reader.readAsText(file);
}

function resetReview() {
  if (!confirm("Clear the current review and start a blank file?")) return;
  localStorage.removeItem(STORAGE_KEY);
  Object.assign(state, freshState());
  activeView = "summary";
  render();
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" }[c]));
}

function escapeAttr(value) {
  return escapeHtml(value ?? "");
}

render();
