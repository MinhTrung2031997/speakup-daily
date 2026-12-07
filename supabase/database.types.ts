export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      answers: {
        Row: {
          answer: string
          answer_date: string
          builder: Json | null
          client_id: string | null
          created_at: string
          id: string
          input_mode: string
          question: string
          question_id: string | null
          retry: Json | null
          retry_score: number | null
          topic_name: string
          updated_at: string
          upgrade: Json | null
          pronunciation: Json | null
          user_id: string
          replay: Json | null
        }
        Insert: {
          answer?: string
          answer_date?: string
          builder?: Json | null
          client_id?: string | null
          created_at?: string
          id?: string
          input_mode?: string
          question?: string
          question_id?: string | null
          retry?: Json | null
          retry_score?: number | null
          topic_name?: string
          updated_at?: string
          upgrade?: Json | null
          pronunciation?: Json | null
          user_id?: string
          replay?: Json | null
        }
        Update: {
          answer?: string
          answer_date?: string
          builder?: Json | null
          client_id?: string | null
          created_at?: string
          id?: string
          input_mode?: string
          question?: string
          question_id?: string | null
          retry?: Json | null
          retry_score?: number | null
          topic_name?: string
          updated_at?: string
          upgrade?: Json | null
          pronunciation?: Json | null
          user_id?: string
          replay?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "answers_question_id_user_id_fkey"
            columns: ["question_id", "user_id"]
            isOneToOne: false
            referencedRelation: "daily_questions"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      chat_messages: {
        Row: {
          created_at: string
          id: string
          nudge: string | null
          position: number
          role: string
          session_id: string
          text: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          nudge?: string | null
          position: number
          role: string
          session_id: string
          text: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          nudge?: string | null
          position?: number
          role?: string
          session_id?: string
          text?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_messages_session_id_user_id_fkey"
            columns: ["session_id", "user_id"]
            isOneToOne: false
            referencedRelation: "chat_sessions"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      chat_sessions: {
        Row: {
          client_id: string | null
          created_at: string
          feedback: Json | null
          id: string
          question: string
          question_id: string | null
          session_date: string
          topic_name: string
          updated_at: string
          user_id: string
        }
        Insert: {
          client_id?: string | null
          created_at?: string
          feedback?: Json | null
          id?: string
          question?: string
          question_id?: string | null
          session_date?: string
          topic_name?: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          client_id?: string | null
          created_at?: string
          feedback?: Json | null
          id?: string
          question?: string
          question_id?: string | null
          session_date?: string
          topic_name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_sessions_question_id_user_id_fkey"
            columns: ["question_id", "user_id"]
            isOneToOne: false
            referencedRelation: "daily_questions"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      daily_activity: {
        Row: {
          activity_date: string
          created_at: string
          practice_count: number
          seconds_spoken: number
          updated_at: string
          user_id: string
        }
        Insert: {
          activity_date?: string
          created_at?: string
          practice_count?: number
          seconds_spoken?: number
          updated_at?: string
          user_id?: string
        }
        Update: {
          activity_date?: string
          created_at?: string
          practice_count?: number
          seconds_spoken?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      daily_questions: {
        Row: {
          client_id: string | null
          created_at: string
          id: string
          question: string
          question_date: string
          starters: string[]
          suggested: Json | null
          topic_id: string | null
          topic_name: string
          updated_at: string
          user_id: string
          seed: string | null
          hidden: boolean
        }
        Insert: {
          client_id?: string | null
          created_at?: string
          id?: string
          question: string
          question_date?: string
          starters?: string[]
          suggested?: Json | null
          topic_id?: string | null
          topic_name?: string
          updated_at?: string
          user_id?: string
          seed?: string | null
          hidden?: boolean
        }
        Update: {
          client_id?: string | null
          created_at?: string
          id?: string
          question?: string
          question_date?: string
          starters?: string[]
          suggested?: Json | null
          topic_id?: string | null
          topic_name?: string
          updated_at?: string
          user_id?: string
          seed?: string | null
          hidden?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "daily_questions_topic_id_user_id_fkey"
            columns: ["topic_id", "user_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      fluency_stats: {
        Row: {
          answer_id: string | null
          chat_session_id: string | null
          created_at: string
          duration_seconds: number
          filler_count: number
          filler_words: Json
          id: string
          kind: string
          long_pauses: number
          longest_pause_seconds: number
          recorded_date: string
          restart_examples: string[]
          restarts: number
          tip: string
          updated_at: string
          user_id: string
          words: number
          wpm: number
        }
        Insert: {
          answer_id?: string | null
          chat_session_id?: string | null
          created_at?: string
          duration_seconds?: number
          filler_count?: number
          filler_words?: Json
          id?: string
          kind?: string
          long_pauses?: number
          longest_pause_seconds?: number
          recorded_date?: string
          restart_examples?: string[]
          restarts?: number
          tip?: string
          updated_at?: string
          user_id?: string
          words?: number
          wpm?: number
        }
        Update: {
          answer_id?: string | null
          chat_session_id?: string | null
          created_at?: string
          duration_seconds?: number
          filler_count?: number
          filler_words?: Json
          id?: string
          kind?: string
          long_pauses?: number
          longest_pause_seconds?: number
          recorded_date?: string
          restart_examples?: string[]
          restarts?: number
          tip?: string
          updated_at?: string
          user_id?: string
          words?: number
          wpm?: number
        }
        Relationships: [
          {
            foreignKeyName: "fluency_stats_answer_id_user_id_fkey"
            columns: ["answer_id", "user_id"]
            isOneToOne: false
            referencedRelation: "answers"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "fluency_stats_chat_session_id_user_id_fkey"
            columns: ["chat_session_id", "user_id"]
            isOneToOne: false
            referencedRelation: "chat_sessions"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      listening_sessions: {
        Row: {
          accent: string
          answers: Json | null
          created_at: string
          dictation_accuracy: number | null
          dictation_text: string | null
          drill: Json
          id: string
          level: string
          question_score: number | null
          retell: Json | null
          retell_score: number | null
          session_date: string
          speed: number
          topic: string
          updated_at: string
          pronunciation: Json | null
          user_id: string
        }
        Insert: {
          accent?: string
          answers?: Json | null
          created_at?: string
          dictation_accuracy?: number | null
          dictation_text?: string | null
          drill: Json
          id?: string
          level?: string
          question_score?: number | null
          retell?: Json | null
          retell_score?: number | null
          session_date?: string
          speed?: number
          topic?: string
          updated_at?: string
          pronunciation?: Json | null
          user_id?: string
        }
        Update: {
          accent?: string
          answers?: Json | null
          created_at?: string
          dictation_accuracy?: number | null
          dictation_text?: string | null
          drill?: Json
          id?: string
          level?: string
          question_score?: number | null
          retell?: Json | null
          retell_score?: number | null
          session_date?: string
          speed?: number
          topic?: string
          updated_at?: string
          pronunciation?: Json | null
          user_id?: string
        }
        Relationships: []
      }
      phrase_reviews: {
        Row: {
          created_at: string
          feedback: string
          id: string
          ok: boolean
          phrase_id: string
          review_date: string
          sentence: string
          updated_at: string
          user_id: string
          level: string | null
          drill: string | null
        }
        Insert: {
          created_at?: string
          feedback?: string
          id?: string
          ok: boolean
          phrase_id: string
          review_date?: string
          sentence: string
          updated_at?: string
          user_id?: string
          level?: string | null
          drill?: string | null
        }
        Update: {
          created_at?: string
          feedback?: string
          id?: string
          ok?: boolean
          phrase_id?: string
          review_date?: string
          sentence?: string
          updated_at?: string
          user_id?: string
          level?: string | null
          drill?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "phrase_reviews_phrase_id_user_id_fkey"
            columns: ["phrase_id", "user_id"]
            isOneToOne: false
            referencedRelation: "phrases"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      phrases: {
        Row: {
          added_date: string
          client_id: string | null
          created_at: string
          due: string
          example: string
          id: string
          last_reviewed_at: string | null
          meaning: string
          phrase: string
          source: string
          source_answer_id: string | null
          stage: number
          updated_at: string
          user_id: string
          origin: string
          learned_by_voice: boolean
        }
        Insert: {
          added_date?: string
          client_id?: string | null
          created_at?: string
          due?: string
          example?: string
          id?: string
          last_reviewed_at?: string | null
          meaning?: string
          phrase: string
          source?: string
          source_answer_id?: string | null
          stage?: number
          updated_at?: string
          user_id?: string
          origin?: string
          learned_by_voice?: boolean
        }
        Update: {
          added_date?: string
          client_id?: string | null
          created_at?: string
          due?: string
          example?: string
          id?: string
          last_reviewed_at?: string | null
          meaning?: string
          phrase?: string
          source?: string
          source_answer_id?: string | null
          stage?: number
          updated_at?: string
          user_id?: string
          origin?: string
          learned_by_voice?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "phrases_source_answer_id_user_id_fkey"
            columns: ["source_answer_id", "user_id"]
            isOneToOne: false
            referencedRelation: "answers"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      pronunciation_items: {
        Row: {
          created_at: string
          heard: string
          id: string
          ipa: string
          issue: string
          last_seen: string
          next_review: string
          note: string
          stage: number
          times_seen: number
          updated_at: string
          user_id: string
          word: string
        }
        Insert: {
          created_at?: string
          heard?: string
          id?: string
          ipa?: string
          issue?: string
          last_seen?: string
          next_review?: string
          note?: string
          stage?: number
          times_seen?: number
          updated_at?: string
          user_id?: string
          word: string
        }
        Update: {
          created_at?: string
          heard?: string
          id?: string
          ipa?: string
          issue?: string
          last_seen?: string
          next_review?: string
          note?: string
          stage?: number
          times_seen?: number
          updated_at?: string
          user_id?: string
          word?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          city: string
          created_at: string
          facts: string
          goals: string
          hobbies: string
          job: string
          level: string
          name: string
          updated_at: string
          user_id: string
        }
        Insert: {
          city?: string
          created_at?: string
          facts?: string
          goals?: string
          hobbies?: string
          job?: string
          level?: string
          name?: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          city?: string
          created_at?: string
          facts?: string
          goals?: string
          hobbies?: string
          job?: string
          level?: string
          name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      recordings: {
        Row: {
          answer_id: string | null
          bytes: number
          created_at: string
          duration_seconds: number
          id: string
          kind: string
          listening_id: string | null
          mime_type: string
          path: string
          question_id: string | null
          question_type: string | null
          starred: boolean
          user_id: string
        }
        Insert: {
          answer_id?: string | null
          bytes?: number
          created_at?: string
          duration_seconds?: number
          id?: string
          kind: string
          listening_id?: string | null
          mime_type?: string
          path: string
          question_id?: string | null
          question_type?: string | null
          starred?: boolean
          user_id?: string
        }
        Update: {
          answer_id?: string | null
          bytes?: number
          created_at?: string
          duration_seconds?: number
          id?: string
          kind?: string
          listening_id?: string | null
          mime_type?: string
          path?: string
          question_id?: string | null
          question_type?: string | null
          starred?: boolean
          user_id?: string
        }
        Relationships: []
      }
      shadowing_attempts: {
        Row: {
          answer_id: string | null
          attempt_date: string
          chat_message_id: string | null
          created_at: string
          duration_seconds: number
          id: string
          recording_path: string | null
          score: number | null
          sentence: string
          sentence_index: number
          source_text: string
          transcript: string
          updated_at: string
          pronunciation: Json | null
          user_id: string
        }
        Insert: {
          answer_id?: string | null
          attempt_date?: string
          chat_message_id?: string | null
          created_at?: string
          duration_seconds?: number
          id?: string
          recording_path?: string | null
          score?: number | null
          sentence: string
          sentence_index?: number
          source_text?: string
          transcript?: string
          updated_at?: string
          pronunciation?: Json | null
          user_id?: string
        }
        Update: {
          answer_id?: string | null
          attempt_date?: string
          chat_message_id?: string | null
          created_at?: string
          duration_seconds?: number
          id?: string
          recording_path?: string | null
          score?: number | null
          sentence?: string
          sentence_index?: number
          source_text?: string
          transcript?: string
          updated_at?: string
          pronunciation?: Json | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shadowing_attempts_answer_id_user_id_fkey"
            columns: ["answer_id", "user_id"]
            isOneToOne: false
            referencedRelation: "answers"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "shadowing_attempts_chat_message_id_user_id_fkey"
            columns: ["chat_message_id", "user_id"]
            isOneToOne: false
            referencedRelation: "chat_messages"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      topics: {
        Row: {
          active: boolean
          created_at: string
          emoji: string
          id: string
          is_custom: boolean
          name: string
          slug: string
          sort_order: number
          updated_at: string
          user_id: string
          favorite: boolean
        }
        Insert: {
          active?: boolean
          created_at?: string
          emoji?: string
          id?: string
          is_custom?: boolean
          name: string
          slug: string
          sort_order?: number
          updated_at?: string
          user_id?: string
          favorite?: boolean
        }
        Update: {
          active?: boolean
          created_at?: string
          emoji?: string
          id?: string
          is_custom?: boolean
          name?: string
          slug?: string
          sort_order?: number
          updated_at?: string
          user_id?: string
          favorite?: boolean
        }
        Relationships: []
      }
      suggested_answers: {
        Row: { created_at: string; data: Json; id: string; question_id: string; updated_at: string; user_id: string }
        Insert: { created_at?: string; data: Json; id?: string; question_id: string; updated_at?: string; user_id?: string }
        Update: { created_at?: string; data?: Json; id?: string; question_id?: string; updated_at?: string; user_id?: string }
        Relationships: []
      }
      word_hunt_days: {
        Row: { created_at: string; hunt_date: string; id: string; targets: Json; user_id: string }
        Insert: { created_at?: string; hunt_date: string; id?: string; targets?: Json; user_id?: string }
        Update: { created_at?: string; hunt_date?: string; id?: string; targets?: Json; user_id?: string }
        Relationships: []
      }
      word_hunt_uses: {
        Row: { answer_ref: string; better: string; created_at: string; evidence: string; hunt_date: string; id: string; level: string; note: string; phrase: string; question: string; source: string; user_id: string }
        Insert: { answer_ref: string; better?: string; created_at?: string; evidence?: string; hunt_date: string; id?: string; level: string; note?: string; phrase: string; question?: string; source?: string; user_id?: string }
        Update: { answer_ref?: string; better?: string; created_at?: string; evidence?: string; hunt_date?: string; id?: string; level?: string; note?: string; phrase?: string; question?: string; source?: string; user_id?: string }
        Relationships: []
      }
      partner_sessions: {
        Row: { created_at: string; feedback: Json | null; id: string; kind: string; ref: string; session_date: string; title: string; turns: Json; updated_at: string; user_id: string; voice_only: boolean }
        Insert: { created_at?: string; feedback?: Json | null; id?: string; kind: string; ref?: string; session_date?: string; title?: string; turns?: Json; updated_at?: string; user_id?: string; voice_only?: boolean }
        Update: { created_at?: string; feedback?: Json | null; id?: string; kind?: string; ref?: string; session_date?: string; title?: string; turns?: Json; updated_at?: string; user_id?: string; voice_only?: boolean }
        Relationships: []
      }
      story_bank: {
        Row: { beats: Json; created_at: string; phrases_to_keep: Json; polished: string; retell: string; retell_check: Json | null; retells: number; slot_id: string; structure: string; transcript: string; updated_at: string; user_id: string }
        Insert: { beats?: Json; created_at?: string; phrases_to_keep?: Json; polished?: string; retell?: string; retell_check?: Json | null; retells?: number; slot_id: string; structure?: string; transcript?: string; updated_at?: string; user_id?: string }
        Update: { beats?: Json; created_at?: string; phrases_to_keep?: Json; polished?: string; retell?: string; retell_check?: Json | null; retells?: number; slot_id?: string; structure?: string; transcript?: string; updated_at?: string; user_id?: string }
        Relationships: []
      }
      overused_swaps: {
        Row: { created_at: string; swaps: Json; user_id: string; word: string }
        Insert: { created_at?: string; swaps?: Json; user_id?: string; word: string }
        Update: { created_at?: string; swaps?: Json; user_id?: string; word?: string }
        Relationships: []
      }
      daily_plans: {
        Row: { user_id: string; plan_date: string; items: Json; light: boolean; question: string | null; streak: number; question_done: boolean; reviews_done: boolean; streak_day: boolean; left_text: string | null; left_mins: number; reviews_left: number; completed_at: string | null; created_at: string; updated_at: string }
        Insert: { user_id?: string; plan_date: string; items?: Json; light?: boolean; question?: string | null; streak?: number; question_done?: boolean; reviews_done?: boolean; streak_day?: boolean; left_text?: string | null; left_mins?: number; reviews_left?: number; completed_at?: string | null; created_at?: string; updated_at?: string }
        Update: { user_id?: string; plan_date?: string; items?: Json; light?: boolean; question?: string | null; streak?: number; question_done?: boolean; reviews_done?: boolean; streak_day?: boolean; left_text?: string | null; left_mins?: number; reviews_left?: number; completed_at?: string | null; created_at?: string; updated_at?: string }
        Relationships: []
      }
      answer_reviews: {
        Row: { user_id: string; answer_id: string; due_at: string; interval_step: number; last_result: string; last_reviewed_on: string | null; reviews: number; created_at: string; updated_at: string }
        Insert: { user_id?: string; answer_id: string; due_at: string; interval_step?: number; last_result?: string; last_reviewed_on?: string | null; reviews?: number; created_at?: string; updated_at?: string }
        Update: { user_id?: string; answer_id?: string; due_at?: string; interval_step?: number; last_result?: string; last_reviewed_on?: string | null; reviews?: number; created_at?: string; updated_at?: string }
        Relationships: []
      }
      reminder_settings: {
        Row: { user_id: string; enabled: boolean; remind_time: string; days: number[]; timezone: string; evening: boolean; evening_time: string; updated_at: string }
        Insert: { user_id?: string; enabled?: boolean; remind_time?: string; days?: number[]; timezone?: string; evening?: boolean; evening_time?: string; updated_at?: string }
        Update: { user_id?: string; enabled?: boolean; remind_time?: string; days?: number[]; timezone?: string; evening?: boolean; evening_time?: string; updated_at?: string }
        Relationships: []
      }
      push_subscriptions: {
        Row: { id: string; user_id: string; endpoint: string; p256dh: string; auth: string; user_agent: string | null; failures: number; last_ok_at: string | null; created_at: string }
        Insert: { id?: string; user_id?: string; endpoint: string; p256dh: string; auth: string; user_agent?: string | null; failures?: number; last_ok_at?: string | null; created_at?: string }
        Update: { id?: string; user_id?: string; endpoint?: string; p256dh?: string; auth?: string; user_agent?: string | null; failures?: number; last_ok_at?: string | null; created_at?: string }
        Relationships: []
      }
      push_log: {
        Row: { id: string; user_id: string; local_date: string; kind: string; title: string | null; body: string | null; sent: number; status: string | null; created_at: string }
        Insert: { id?: string; user_id: string; local_date: string; kind: string; title?: string | null; body?: string | null; sent?: number; status?: string | null; created_at?: string }
        Update: { id?: string; user_id?: string; local_date?: string; kind?: string; title?: string | null; body?: string | null; sent?: number; status?: string | null; created_at?: string }
        Relationships: []
      }
      answer_upgrades: {
        Row: { id: string; user_id: string; answer_id: string; data: Json; created_at: string }
        Insert: { id?: string; user_id?: string; answer_id: string; data: Json; created_at?: string }
        Update: { id?: string; user_id?: string; answer_id?: string; data?: Json; created_at?: string }
        Relationships: []
      }
      ielts_goals: {
        Row: { user_id: string; target_band: string; track: string; updated_at: string }
        Insert: { user_id?: string; target_band?: string; track?: string; updated_at?: string }
        Update: { user_id?: string; target_band?: string; track?: string; updated_at?: string }
        Relationships: []
      }
      ielts_listening_sessions: {
        Row: { id: string; user_id: string; session_date: string; section: number; set_id: string; set_title: string; mode: string; duration_sec: number; correct_count: number; total_count: number; estimated_band: number | null; answers: Json; explains: Json; created_at: string }
        Insert: { id?: string; user_id?: string; session_date: string; section: number; set_id: string; set_title?: string; mode: string; duration_sec?: number; correct_count: number; total_count: number; estimated_band?: number | null; answers?: Json; explains?: Json; created_at?: string }
        Update: { id?: string; user_id?: string; session_date?: string; section?: number; set_id?: string; set_title?: string; mode?: string; duration_sec?: number; correct_count?: number; total_count?: number; estimated_band?: number | null; answers?: Json; explains?: Json; created_at?: string }
        Relationships: []
      }
      ielts_reading_sessions: {
        Row: { id: string; user_id: string; session_date: string; track: string; passage_id: string; passage_title: string; timed: boolean; duration_sec: number; correct_count: number; total_count: number; estimated_band: number | null; answers: Json; explains: Json; created_at: string }
        Insert: { id?: string; user_id?: string; session_date: string; track: string; passage_id: string; passage_title?: string; timed?: boolean; duration_sec?: number; correct_count: number; total_count: number; estimated_band?: number | null; answers?: Json; explains?: Json; created_at?: string }
        Update: { id?: string; user_id?: string; session_date?: string; track?: string; passage_id?: string; passage_title?: string; timed?: boolean; duration_sec?: number; correct_count?: number; total_count?: number; estimated_band?: number | null; answers?: Json; explains?: Json; created_at?: string }
        Relationships: []
      }
      ielts_writing_sessions: {
        Row: { id: string; user_id: string; session_date: string; task_type: string; prompt_id: string; prompt_title: string; target_band: string; essay_text: string; word_count: number; duration_sec: number; timed: boolean; overall_band: number | null; criteria: Json; eval: Json; outline: Json | null; revision_of: string | null; created_at: string }
        Insert: { id?: string; user_id?: string; session_date: string; task_type: string; prompt_id: string; prompt_title?: string; target_band: string; essay_text?: string; word_count?: number; duration_sec?: number; timed?: boolean; overall_band?: number | null; criteria?: Json; eval?: Json; outline?: Json | null; revision_of?: string | null; created_at?: string }
        Update: { id?: string; user_id?: string; session_date?: string; task_type?: string; prompt_id?: string; prompt_title?: string; target_band?: string; essay_text?: string; word_count?: number; duration_sec?: number; timed?: boolean; overall_band?: number | null; criteria?: Json; eval?: Json; outline?: Json | null; revision_of?: string | null; created_at?: string }
        Relationships: []
      }
      ielts_speaking_sessions: {
        Row: { id: string; user_id: string; session_date: string; set_id: string; mode: string; target_band: string; turns: Json; prep_notes: string; prep_hint: Json | null; eval: Json; overall: number | null; fluency: number | null; vocabulary: number | null; grammar: number | null; pronunciation: number | null; part2_audio_path: string | null; created_at: string }
        Insert: { id?: string; user_id?: string; session_date: string; set_id: string; mode: string; target_band: string; turns?: Json; prep_notes?: string; prep_hint?: Json | null; eval?: Json; overall?: number | null; fluency?: number | null; vocabulary?: number | null; grammar?: number | null; pronunciation?: number | null; part2_audio_path?: string | null; created_at?: string }
        Update: { id?: string; user_id?: string; session_date?: string; set_id?: string; mode?: string; target_band?: string; turns?: Json; prep_notes?: string; prep_hint?: Json | null; eval?: Json; overall?: number | null; fluency?: number | null; vocabulary?: number | null; grammar?: number | null; pronunciation?: number | null; part2_audio_path?: string | null; created_at?: string }
        Relationships: []
      }
      quickfire_rounds: {
        Row: { id: string; user_id: string; round_date: string; level: string; start_limit: number; avg_start: number | null; fillers_per_min: number | null; longest_pause: number | null; misses: number; answers: Json; best_index: number | null; worst_index: number | null; filler_source: string; created_at: string }
        Insert: { id?: string; user_id?: string; round_date: string; level?: string; start_limit?: number; avg_start?: number | null; fillers_per_min?: number | null; longest_pause?: number | null; misses?: number; answers?: Json; best_index?: number | null; worst_index?: number | null; filler_source?: string; created_at?: string }
        Update: { id?: string; user_id?: string; round_date?: string; level?: string; start_limit?: number; avg_start?: number | null; fillers_per_min?: number | null; longest_pause?: number | null; misses?: number; answers?: Json; best_index?: number | null; worst_index?: number | null; filler_source?: string; created_at?: string }
        Relationships: []
      }
      say_sessions: {
        Row: { created_at: string; grade: Json | null; id: string; input: string; input_lang: string; picked: number | null; result: Json; session_date: string; shadowed: boolean; updated_at: string; user_id: string }
        Insert: { created_at?: string; grade?: Json | null; id?: string; input: string; input_lang?: string; picked?: number | null; result: Json; session_date?: string; shadowed?: boolean; updated_at?: string; user_id?: string }
        Update: { created_at?: string; grade?: Json | null; id?: string; input?: string; input_lang?: string; picked?: number | null; result?: Json; session_date?: string; shadowed?: boolean; updated_at?: string; user_id?: string }
        Relationships: []
      }
      word_sessions: {
        Row: { completed_at: string | null; created_at: string; id: string; progress: Json; session_date: string; topic: string; updated_at: string; user_id: string; words: Json }
        Insert: { completed_at?: string | null; created_at?: string; id?: string; progress?: Json; session_date: string; topic?: string; updated_at?: string; user_id?: string; words?: Json }
        Update: { completed_at?: string | null; created_at?: string; id?: string; progress?: Json; session_date?: string; topic?: string; updated_at?: string; user_id?: string; words?: Json }
        Relationships: []
      }
      user_settings: {
        Row: {
          created_at: string
          dark: boolean
          fast_mode: boolean
          ask_aloud: boolean
          listening_mode: boolean
          model: string
          onboarded: boolean
          rate: number
          updated_at: string
          user_id: string
          voice_uri: string
        }
        Insert: {
          created_at?: string
          dark?: boolean
          fast_mode?: boolean
          ask_aloud?: boolean
          listening_mode?: boolean
          model?: string
          onboarded?: boolean
          rate?: number
          updated_at?: string
          user_id?: string
          voice_uri?: string
        }
        Update: {
          created_at?: string
          dark?: boolean
          fast_mode?: boolean
          ask_aloud?: boolean
          listening_mode?: boolean
          model?: string
          onboarded?: boolean
          rate?: number
          updated_at?: string
          user_id?: string
          voice_uri?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      delete_my_sessions: {
        Args: { p_targets: Json }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
