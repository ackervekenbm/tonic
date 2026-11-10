import { Trans } from '@lingui/react/macro';
import { createLazyRoute } from '@tanstack/react-router';
import type { ReactNode } from 'react';

// Placeholders: Task 11 fills the course map and lessons.
const Placeholder = ({ title }: { title: ReactNode }) => (
  <section className="pt-6 lg:pt-0">
    <h1 className="text-4xl font-semibold tracking-tight">{title}</h1>
  </section>
);

export const Route = createLazyRoute('/_app/learn')({ component: () => <Placeholder title={<Trans>Learn</Trans>} /> });
export const LessonRoute = createLazyRoute('/_app/learn/$lessonId')({ component: () => <Placeholder title={<Trans>Lesson</Trans>} /> });
