const GRADES = ["playgroup", "nursery", "prep", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];

/** Position of a class name such as "Class Four-B" or "Grade 4" in school order; higher means older. */
export function gradeRank(className: string): number {
  const word = className.toLowerCase().replace(/^(class|grade)\s+/, "").split(/[-\s]/)[0] ?? "";
  const n = Number(word);
  return Number.isInteger(n) && n > 0 ? GRADES.indexOf("one") + n - 1 : GRADES.indexOf(word);
}
