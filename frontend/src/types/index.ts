export interface LevelInfo {
  level: number;
  total_xp: number;
  xp_in_level: number;
  xp_to_next_level: number;
  level_min_xp: number;
  level_max_xp: number;
  progress_pct: number;
}

export interface UserSettings {
  wake_up_target: string;
  study_durations: Record<string, number>;
  xp_allocation: Record<string, number>;
  gaming_weekday_target_min: number;
  gaming_weekday_max_min: number;
  gaming_weekend_target_min: number;
  gaming_weekend_max_min: number;
  donghua_start_date: string;
  donghua_end_date: string;
  movie_night_day: 'Saturday' | 'Sunday';
  theme: 'dark' | 'light';
  notifications_enabled: boolean;
  timezone: string;
  rest_days: string[];
}

export interface User {
  id: string;
  name: string;
  email: string;
  settings: UserSettings;
  created_at?: string;
  level_info: LevelInfo;
}

export interface DailyTask {
  id: string;
  date: string;
  activity_key: string | null;
  title: string;
  category: string;
  group: 'morning' | 'study' | 'additional' | 'custom';
  target: string;
  mandatory: boolean;
  xp_reward: number;
  completed: boolean;
  completed_at?: string | null;
  notes?: string;
  order: number;
  is_custom: boolean;
}

export interface MovieSnapshot {
  title: string;
  language: string;
  genre: string;
  release_year?: number | null;
  poster_url?: string;
}

export interface MovieSelection {
  id: string;
  weekend_key: string;
  weekend_start: string;
  weekend_end: string;
  movie_id: string;
  movie_snapshot: MovieSnapshot;
  status: 'selected' | 'watched' | 'skipped';
  selected_at: string;
  date_watched?: string | null;
  personal_rating?: number | null;
  skip_reason?: string | null;
}

export interface MovieItem {
  id: string;
  title: string;
  language: string;
  genre: string;
  release_year?: number | null;
  poster_url?: string;
  watched: boolean;
  personal_rating?: number | null;
  date_watched?: string | null;
}

export interface DashboardData {
  date: string;
  day_name: string;
  level_info: LevelInfo;
  today_xp: number;
  max_daily_xp: number;
  completion_pct: number;
  completed_tasks_count: number;
  pending_tasks_count: number;
  total_tasks_count: number;
  study_sessions_completed: number;
  study_minutes_today: number;
  study_hours_today: number;
  current_streak: number;
  longest_streak: number;
  weekly_productivity_score: number;
  monthly_productivity_score: number;
  tasks: DailyTask[];
  remaining_tasks: DailyTask[];
  movie_night: {
    next_date: string;
    preferred_day: string;
    weekend_selection: MovieSelection | null;
  };
  gaming: {
    is_weekend: boolean;
    used_minutes: number;
    max_minutes: number;
    remaining_minutes: number;
  };
  donghua_restriction: {
    start_date: string;
    end_date: string;
    days_remaining: number;
    status: string;
    days_maintained: number;
  };
}

export interface HeatmapDay {
  date: string;
  weekday: number;
  month: number;
  completion_pct: number;
  intensity: 0 | 1 | 2 | 3 | 4;
  xp_earned: number;
  completed_tasks: number;
  total_tasks: number;
  study_sessions_completed: number;
  study_hours: number;
}

export interface StudySession {
  id: string;
  date: string;
  category: 'dsa' | 'genai' | 'gate' | 'revision';
  session_slot?: string | null;
  title: string;
  target_minutes: number;
  status: 'running' | 'paused' | 'completed' | 'cancelled';
  started_at?: string;
  last_resumed_at?: string | null;
  accumulated_seconds: number;
  duration_minutes: number;
  completed: boolean;
  notes?: string;
}

export interface DsaProblem {
  id: string;
  date: string;
  problem_name: string;
  platform: string;
  topic: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  time_spent_min: number;
  solved: boolean;
  approach: string;
  mistakes: string;
  revision_status: 'Not Needed' | 'Needs Revision' | 'Revised';
}

export interface GenAiTopic {
  id: string;
  date: string;
  topic: string;
  category: string;
  concepts_learned: string;
  practical_exercises: string;
  time_spent_min: number;
  completion_status: 'Not Started' | 'In Progress' | 'Completed';
  notes: string;
  confidence_level: number;
}

export interface GateTopic {
  id: string;
  date: string;
  subject: string;
  topic: string;
  concepts_studied: string;
  pyq_attempted: number;
  correct_answers: number;
  incorrect_answers: number;
  time_spent_min: number;
  revision_status: 'Not Started' | 'Needs Revision' | 'Revised';
}

export interface Achievement {
  code: string;
  title: string;
  description: string;
  icon: string;
  category: string;
  target: number;
  progress: number;
  unlocked: boolean;
  unlocked_at?: string | null;
}

export interface StreakRecord {
  key: string;
  label: string;
  current_streak: number;
  longest_streak: number;
  missed_days: number;
  monthly_consistency: number;
  total_active_days: number;
  last_active_date?: string | null;
}

export interface XpTransaction {
  id: string;
  date: string;
  activity_key: string;
  amount: number;
  description: string;
  category: string;
  created_at: string;
}

export interface FlashcardCard {
  question: string;
  answer: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  mastered?: boolean;
}

export interface FlashcardItem {
  id: string;
  subject: string;
  topic: string;
  count: number;
  cards?: FlashcardCard[];
  ai_generated?: boolean;
  difficulty?: string;
  creation_date: string;
  revision_status: 'Pending' | 'Reviewed' | 'Mastered';
  notes: string;
}

export interface JournalEntry {
  id?: string;
  date: string;
  tasks_completed: string;
  concepts_learned: string;
  problems_encountered: string;
  mistakes_made: string;
  tomorrow_priorities: string;
  personal_reflection: string;
  physical_notebook_updated: boolean;
}

export interface CareerActivity {
  id: string;
  platform: 'LinkedIn' | 'Naukri';
  activity_type: string;
  title: string;
  description: string;
  status: 'Pending' | 'In Progress' | 'Completed';
  date: string;
  next_reminder_date?: string | null;
}
