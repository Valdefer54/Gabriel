// Pure helpers for the panel Sections and Carousels. No DOM and no chrome.* calls.
// The Section labels group categories for display only. They make no claim about truth.
export const SECTIONS = ['Biases', 'Fallacies', 'Other points'];

const biasCategories = ['Possible bias', 'Opinion', 'Possible ragebait'];
const fallacyCategories = ['Possible fallacy'];

// Total: an absent or unknown category falls through to 'Other points'.
export function sectionFor(category) {
  if (biasCategories.includes(category)) return 'Biases';
  if (fallacyCategories.includes(category)) return 'Fallacies';
  return 'Other points';
}

export function partitionFindings(findings) {
  const partition = { 'Biases': [], 'Fallacies': [], 'Other points': [] };
  for (const finding of Array.isArray(findings) ? findings : []) partition[sectionFor(finding?.category)].push(finding);
  return partition;
}

export function firstNonEmptySection(partition) {
  return SECTIONS.find(name => partition?.[name]?.length) || SECTIONS[0];
}

// position is 1-based. Wraps in both directions. Returns 1 when length is below 1.
export function carouselReducer(position, length, action) {
  if (!Number.isInteger(length) || length < 1) return 1;
  const current = Number.isInteger(position) && position >= 1 && position <= length ? position : 1;
  if (action === 'next') return current === length ? 1 : current + 1;
  if (action === 'previous') return current === 1 ? length : current - 1;
  return current;
}

// Never alters the text. `visible` is always the complete string, so a collapsed preview is a
// presentation choice (CSS line clamp) and `isTruncated` only says whether a Show more control is needed.
const charsPerLine = 40;
export function collapsedText(fullText, expanded, maxLines = 3) {
  const text = typeof fullText === 'string' ? fullText : '';
  const lines = text.split(/\r\n|[\r\n]/u).reduce((total, line) => total + Math.max(1, Math.ceil(line.length / charsPerLine)), 0);
  const exceeds = lines > maxLines;
  return { visible: text, isTruncated: exceeds && !expanded };
}

export function conversationRegionState(turnCount) {
  return { conversationScrolls: Number.isInteger(turnCount) && turnCount >= 1, analysisViewScrolls: false };
}

// Display metadata only. SECTIONS and every existing export stay as they are.
export const SECTION_DISPLAY = [
  { name: 'Fallacies',    key: 'fallacies', label: 'Possible fallacies', emptyNote: 'Nothing flagged here' },
  { name: 'Biases',       key: 'biases',    label: 'Possible biases',    emptyNote: 'Nothing flagged here' },
  { name: 'Other points', key: 'other',     label: 'Other points',       emptyNote: 'Nothing flagged here' }
];
