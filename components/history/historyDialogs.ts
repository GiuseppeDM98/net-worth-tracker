/**
 * The one `import()` target of Storico's dialogs (lazyHistoryDialogs.tsx): behind one target their
 * files arrive together, instead of cutting the shared modules into more chunks.
 */
export { CreateManualSnapshotModal } from '@/components/CreateManualSnapshotModal';
export { MonthNoteDialog } from '@/components/month-notes/MonthNoteDialog';
export { SnapshotSearchDialog } from './SnapshotSearchDialog';
