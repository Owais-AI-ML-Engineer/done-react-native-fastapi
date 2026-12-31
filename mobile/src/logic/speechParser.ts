import { categoryOf, EMPTY, type Category, type ParsedTask } from './tasks.ts';

const NOT = String.raw`(?:(?:not|non|nor|neither)[\s-]*)`;
const IMPORTANT = `(${NOT}|un)?important`;
const URGENT = `(${NOT})?urgent`;
const JOIN = String.raw`[\s,/.-]*(?:(?:and|but|or)\b)?[\s,/.-]*`;
const BEFORE = String.raw`(?:\b(?:this is|it is|it's)\s+)?(?:\ban?\s+)?\b`;
const AFTER = String.raw`\b(?:\s+task\b)?`;

const importantFirst = new RegExp(BEFORE + IMPORTANT + JOIN + URGENT + AFTER, 'i');
const urgentFirst = new RegExp(BEFORE + URGENT + JOIN + IMPORTANT + AFTER, 'i');
const descriptionWord = /\bdescription\b(?:\s+is\b)?/i;
const titleWord = /^title\b(?:\s+is\b)?/i;

const LONGEST_TITLE = 12; // Words

/** Expects "<category> <title> description <description>"; the category may be anywhere. */
export function parseSpeech(speech: string): ParsedTask {
  let category: Category | null = null;
  let text = speech;

  const importantMatch = importantFirst.exec(speech);
  const match = importantMatch ?? urgentFirst.exec(speech);
  if (match) {
    const first = !match[1];
    const second = !match[2];
    category = importantMatch ? categoryOf(first, second) : categoryOf(second, first);
    text = speech.slice(0, match.index) + speech.slice(match.index + match[0].length);
  }

  const keyword = descriptionWord.exec(text);
  const beforeKeyword = keyword ? text.slice(0, keyword.index) : text;
  const title = tidy(tidy(beforeKeyword).replace(titleWord, ''));
  const description = keyword ? tidy(text.slice(keyword.index + keyword[0].length)) : '';
  if (keyword && title) return { ...EMPTY, title, description, category };

  // No "description" keyword (or no title before it): a normal sentence is just a title.
  const whole = title || description;
  const words = whole.split(' ');
  return words.length <= LONGEST_TITLE
    ? { ...EMPTY, title: whole, description: '', category }
    : { ...EMPTY, title: tidy(words.slice(0, LONGEST_TITLE).join(' ')), description: whole, category };
}

function tidy(text: string): string {
  const clean = text.replace(/\s+/g, ' ').replace(/^[ ,.:;-]+|[ ,.:;-]+$/g, '');
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}
