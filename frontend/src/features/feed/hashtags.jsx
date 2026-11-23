import { Link } from 'react-router-dom';

const HASHTAG = /(#[\p{L}\p{N}_]+)/gu;

export function renderPostContent(text) {
  const value = text == null ? '' : String(text);
  return value.split(HASHTAG).map((part, index) => (
    part.startsWith('#')
      ? <Link key={index} className="hashtag" to={`/posts?q=${encodeURIComponent(part)}`}>{part}</Link>
      : part
  ));
}

export default renderPostContent;
