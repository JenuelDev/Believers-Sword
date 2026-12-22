import { BrowserWindow } from 'electron';
import { BookmarkEvents } from './bookmark/bookmark';
import ClipNotes from './ClipNotes/ClipNotes';
import downloading from './downloading/downloading';
import highlighting from './highlights/highlighting';
import achievementCounts from './achievements/achievementCounts';
import PrayerList from './PrayerList/PrayerList';
import { ipcVersionEvents } from './Versions/Versions';
import { windowBrowserEvents } from './WindowEvents/BrowserWindowEvents';
import { WindowOpenerIpcEvents } from '../Windows/WindowOpenerIpcEvents';
import { CompareVerseIpcEvents } from '../Windows/CompareVerseWindow';
import notesEvents from './notes/notesEvents';
import dictionaries from './dictionaries/dictionaries';
import strongs from './strongs/strongs';
import { SyncHandlers } from './Sync/SyncHandlers';
import { SermonHandlers } from './Sermons/SermonHandlers';
import { PiperTTSHandlers } from './Piper/PiperTTS';
import Commentaries from '../Modules/Commentaries/Commentaries';
import DailyDevotional from './DailyDevotional/DailyDevotional';
import DevotionalPlan from './DailyDevotional/DevotionalPlan';
import importing from './importing/importing';
import importCommentary from './importing/importCommentary';
import exporting from './exporting/exporting';
import CrossReferences from './CrossReferences/CrossReferences';
import PrayerDays from './PrayerDays/PrayerDays';
import DevotionDays from './DevotionDays/DevotionDays';
import Games from './Games/Games';
import ReminderEvents from './Reminders/Reminders';
import { InfographicsEvents } from '../Grow/Infographics';
import { BibleQuestionsEvents } from '../Grow/BibleQuestions';
import { BibleQuestionWindowEvents } from '../Windows/BibleQuestionWindow';

export default (BrowserWindow: BrowserWindow) => {
    InfographicsEvents(BrowserWindow);
    BibleQuestionsEvents();
    BibleQuestionWindowEvents();
    // Version Events
    ipcVersionEvents();

    // browser window events
    windowBrowserEvents(BrowserWindow);

    // download events
    downloading(BrowserWindow);

    // bookmarks events
    BookmarkEvents(BrowserWindow);

    // Highlighting
    highlighting();
    achievementCounts();

    // ClipNotes
    ClipNotes();

    // Prayer List
    PrayerList();

    // window opener events
    WindowOpenerIpcEvents(BrowserWindow);

    // compare verse window
    CompareVerseIpcEvents();

    // notes events
    notesEvents();

    // dictionary events
    dictionaries();

    // Strong's lexicon lookup
    strongs();

    // sync handlers
    SyncHandlers(BrowserWindow);

    // sermon offline cache + favorites
    SermonHandlers();

    // piper tts handlers
    PiperTTSHandlers(BrowserWindow);

    // commentary handlers
    Commentaries();

    // daily devotional handlers
    DailyDevotional();
    DevotionalPlan();

    // bible import handlers
    importing(BrowserWindow);

    // commentary import handlers
    importCommentary(BrowserWindow);

    // export handlers (PDF, DOCX)
    exporting(BrowserWindow);

    // cross references
    CrossReferences();

    // Prayer-streak days
    PrayerDays();
    DevotionDays();

    // Games (lives + Q&A + True/False + Four Pictures)
    Games();

    // Encouragement reminders (enable/disable + activity ping)
    ReminderEvents();
};
