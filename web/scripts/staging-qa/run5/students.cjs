// Deterministic roster. Per campus: first 3 rows go through the Add Student drawer (with parent e-mail), the rest by CSV import.
const PLAN = require('./plan.cjs');
const BOYS = 'Ahmad Ali Hamza Hassan Usman Ibrahim Zain Abdullah Saad Bilal Rayyan Daniyal Huzaifa Talha Umar Ayaan Shayan Moiz Arham Taha Fahad Haris Shahzaib Musa Yahya'.split(' ');
const GIRLS = 'Fatima Ayesha Zainab Maryam Hania Eshal Anaya Hoorain Amna Iqra Laiba Mahnoor Areeba Zara Minahil Aiza Noor Sana Hira Rida Alishba Emaan Manahil Kinza Dua'.split(' ');
const FAM = 'Khan Malik Butt Chaudhry Sheikh Qureshi Siddiqui Raja Mirza Abbasi Gill Awan Bhatti Dar Kiani Lodhi Niazi Sethi Warraich Javed Hashmi Gondal Cheema Bajwa Soomro'.split(' ');
const DAD = 'Khalid Naveed Asif Imtiaz Shahbaz Rizwan Adnan Kashif Nadeem Sajid Farooq Waseem Azhar Tahir Mansoor Zahid Aamir Sohail Jamil Arshad Pervaiz Shafiq Rashid Iftikhar Munir'.split(' ');
const COUNT = { 'A1:Class One-A': 8, 'A1:Class One-B': 7, 'A1:Class Five-A': 8, 'A2:Class Two-A': 7, 'A2:Class Six-A': 7, 'A3:Class Three-A': 7, 'A3:Class Eight-A': 7, 'B1:Class One-A': 10, 'B1:Class Four-A': 10, 'B1:Class Nine-A': 10, 'C1:Class Two-A': 8, 'D1:Class Three-A': 6 };
let n = 0; const roster = {};
for (const c of PLAN) {
  const rows = [];
  for (const s of c.sections) for (let i = 0; i < COUNT[`${c.id}:${s.grade}-${s.section}`]; i++, n++) {
    const girl = n % 2 === 1, last = FAM[n % FAM.length], dad = DAD[(n * 7) % DAD.length];
    rows.push({ name: `${(girl ? GIRLS : BOYS)[n % 25]} ${last}`, gender: girl ? 'Female' : 'Male', cls: `${s.grade}-${s.section}`, guardian: `${dad} ${last}`, phone: `+92 3${String(10 + (n % 36)).padStart(2, '0')} ${String(4100000 + n * 7919).slice(0, 7)}`, email: '' });
  }
  // drawer rows: one child from the first section, then two more spread across the campus
  const pick = [0, Math.floor(rows.length / 2), rows.length - 1].map(i => rows[i]);
  for (const r of pick) r.email = 'p.' + r.guardian.toLowerCase().replace(/\s+/g, '.') + '.' + c.id.toLowerCase();
  // siblings (same guardian name and phone) in two campuses' rosters, plus one near miss (same name, other phone) in A1
  const sib = (from, to) => Object.assign(rows[to], { guardian: rows[from].guardian, phone: rows[from].phone, name: rows[to].name.split(' ')[0] + ' ' + rows[from].name.split(' ')[1] });
  if (['A1', 'B1'].includes(c.id)) sib(1, rows.length - 3);
  if (c.id === 'A1') { sib(2, rows.length - 4); rows[rows.length - 4].phone = '+92 300 9988771'; }
  roster[c.id] = { drawer: pick, csv: rows.filter(r => !pick.includes(r)) };
}
module.exports = roster;
