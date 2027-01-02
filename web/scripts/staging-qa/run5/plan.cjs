// Day 1 data plan: one entry per campus. fee = [tuition, activity, computer lab] in PKR.
const s = (grade, section, room, cap, fee) => ({ grade: 'Class ' + grade, section, room, cap, fee });
const ALL = [
  { id: 'A1', slug: 'crescent-model', admin: 'A_ADMIN1', teachers: [['Amna Rauf', 'amna.rauf'], ['Shahid Nawaz', 'shahid.nawaz'], ['Farah Zaidi', 'farah.zaidi']], sections: [s('One', 'A', 'Room 1', 30, [5500, 500, 0]), s('One', 'B', 'Room 2', 8, [5500, 500, 0]), s('Five', 'A', 'Room 7', 35, [7000, 700, 800])] },
  { id: 'A2', slug: 'crescent-model', admin: 'A_ADMIN2', teachers: [['Noreen Akhtar', 'noreen.akhtar'], ['Waqar Hassan', 'waqar.hassan']], sections: [s('Two', 'A', 'Room 3', 30, [5800, 500, 0]), s('Six', 'A', 'Room 9', 35, [7500, 700, 800])] },
  { id: 'A3', slug: 'crescent-model', admin: 'A_ADMIN3', teachers: [['Sadia Parveen', 'sadia.parveen'], ['Junaid Aslam', 'junaid.aslam']], sections: [s('Three', 'A', 'Room 4', 30, [6000, 600, 500]), s('Eight', 'A', 'Room 11', 35, [8500, 800, 900])] },
  { id: 'B1', slug: 'margalla-heights', admin: 'B_ADMIN1', teachers: [['Mehwish Anwar', 'mehwish.anwar'], ['Asad Raza', 'asad.raza'], ['Zainab Ali', 'zainab.ali']], sections: [s('One', 'A', 'Iqbal Hall 1', 25, [9000, 800, 0]), s('Four', 'A', 'Iqbal Hall 4', 30, [10500, 1000, 800]), s('Nine', 'A', 'Jinnah Block 2', 30, [13500, 1200, 1500])] },
  { id: 'C1', slug: 'riverside-academy', admin: 'C_ADMIN1', teachers: [['Rukhsana Bibi', 'rukhsana.bibi']], sections: [s('Two', 'A', 'Room 1', 20, [3500, 300, 0])] },
];
ALL.push({ id: 'D1', slug: 'green-valley', admin: 'D_ADMIN1', teachers: [['Bushra Khalid', 'bushra.khalid']], sections: [s('Three', 'A', 'Room 1', 25, [4200, 400, 0])] });
// ONLY=D limits a re-run to one school
module.exports = ALL.filter(c => !process.env.ONLY || c.id.startsWith(process.env.ONLY));
