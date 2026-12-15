export const DIFFICULTIES = ['unrated', 'hard', 'medium', 'easy'];
export const FILTERS = ['all', ...DIFFICULTIES, 'bookmarked'];
export const label = value => value.charAt(0).toUpperCase() + value.slice(1);
export const difficulty = value => DIFFICULTIES.includes(value) ? value : 'unrated';
export const filterQuestions = (questions, filter) => filter === 'all' ? questions : questions.filter(question => filter === 'bookmarked' ? question.bookmarked : question.difficulty === filter);
export function difficultyCounts(questions) {
  return questions.reduce((counts, question) => {
    counts[question.difficulty]++;
    counts.all++;
    if (question.bookmarked) counts.bookmarked++;
    return counts;
  }, Object.fromEntries(FILTERS.map(filter => [filter, 0])));
}
