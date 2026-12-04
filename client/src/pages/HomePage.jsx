import { Link } from 'react-router-dom';
import HomeSectionReveal from '../components/HomeSectionReveal';
import { api } from '../services/api';
import { useApi } from '../hooks/useApi';
import { useVisitCounter } from '../hooks/useVisitCounter';
import CtaSection from '../sections/CtaSection';
import EnrollmentSection from '../sections/EnrollmentSection';
import NewsHero from '../sections/NewsHero';
import NewsSection from '../sections/NewsSection';
import PulseSection from '../sections/PulseSection';
import StatisticsSection from '../sections/StatisticsSection';

/** Share enrollment data across its two sections and refresh statistics after recording a visit. */
export default function HomePage() {
  const news = useApi(api.getNews);
  const hero = useApi(api.getHero);
  const enrollment = useApi(api.getEnrollment);
  const pulse = useApi(api.getPulse);
  const statistics = useApi(api.getStatistics);
  useVisitCounter(statistics.reload);

  const feeds = [hero, news, enrollment, pulse, statistics];
  if (feeds.every(feed => feed.status === 'error')) {
    return (
      <section className="article">
        <h1 className="article__title">Welcome to IDSC</h1>
        <p className="article__body" role="status">Live website updates are temporarily unavailable.</p>
        <div className="state--error">
          <Link className="article__back" to="/admission/requirements">Admission requirements</Link>
          <Link className="article__back" to="/programs/college">College programs</Link>
          <button type="button" className="state__retry" onClick={() => window.location.reload()}>
            Reload page
          </button>
        </div>
      </section>
    );
  }

  return (
    <>
      <NewsHero state={hero} />
      <NewsSection state={news} />
      <EnrollmentSection state={enrollment} />
      <PulseSection state={pulse} />
      <StatisticsSection state={statistics} />
      <CtaSection state={enrollment} />
      <HomeSectionReveal />
    </>
  );
}
