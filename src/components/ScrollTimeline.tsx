import styles from '../sections/Profile.module.css';
import { TIMELINE_MILESTONES } from '../data/timeline';

// 開発の軌跡．公演の日程表のように，左に大きな時期，右に内容を置き，細い線で区切る．スクロールでは動かさない
export function ScrollTimeline() {
  return (
    <ol className={styles.schedule} data-testid="scroll-timeline">
      {TIMELINE_MILESTONES.map(milestone => (
        <li key={milestone.period} className={styles.scheduleRow}>
          <p className={styles.schedulePeriod}>{milestone.period}</p>
          <div>
            <h4 className={styles.scheduleTitle}>{milestone.title}</h4>
            <p className={styles.scheduleText}>{milestone.description}</p>
            <div className={styles.scheduleApps}>
              {milestone.apps.map(appName => <span key={appName}>{appName}</span>)}
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}
