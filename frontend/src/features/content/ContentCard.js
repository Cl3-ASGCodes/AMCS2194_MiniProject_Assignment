import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import MediaFrame from '../../components/MediaFrame';
import { AuthorLink, LimitedText, StatusBadge } from '../../components/ui';
import { contentPlaceholder } from './contentPlaceholder';

const typeLabel = (t, value) => {
  const type = String(value || 'other').toLowerCase();
  return t(`content.type.${type}`, type.charAt(0).toUpperCase() + type.slice(1));
};

export default function ContentCard({ content, showStatus = false }) {
  const { t } = useTranslation();
  const href = `/read/${content.id}`;
  const chapters = Number(content.chapterCount);
  const chapterLabel = Number.isFinite(chapters)
    ? `${chapters} ${t('content.chapters', 'chapters')}`
    : null;

  return (
    <article className="lib-card">
      <Link className="lib-cover-link" to={href}>
        <MediaFrame
          className="lib-cover-frame"
          src={content.coverUrl}
          fallbackSrc={contentPlaceholder(content)}
          alt={content.title}
          ratio="poster"
        />
      </Link>

      <div className="lib-card-body">
        <div className="lib-card-head">
          <Link className="lib-title" to={href}>
            <LimitedText as="h3">{content.title}</LimitedText>
          </Link>
          {showStatus && content.status && content.status !== 'published' && (
            <StatusBadge tone={content.status === 'draft' ? 'warning' : 'neutral'}>
              {t(`content.status.${content.status}`, content.status)}
            </StatusBadge>
          )}
        </div>

        <p className="lib-meta">
          <span>{typeLabel(t, content.contentType)}</span>
          {chapterLabel && <span> · {chapterLabel}</span>}
          {content.isMature && <span> · {t('content.mature', 'Mature')}</span>}
        </p>

        {content.creator && (
          <div className="lib-creator">
            <AuthorLink author={content.creator} authorId={content.creatorId} compact />
          </div>
        )}
      </div>
    </article>
  );
}
