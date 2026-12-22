export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5";
  };
  public: {
    Tables: {
      free_lesson_events: {
        Row: {
          created_at: string;
          detail: string | null;
          event_key: string | null;
          event_type: string;
          id: string;
          utm_campaign: string | null;
          utm_medium: string | null;
          utm_source: string | null;
          visitor_id: string;
        };
        Insert: {
          created_at?: string;
          detail?: string | null;
          event_key?: string | null;
          event_type: string;
          id?: string;
          utm_campaign?: string | null;
          utm_medium?: string | null;
          utm_source?: string | null;
          visitor_id: string;
        };
        Update: {
          created_at?: string;
          detail?: string | null;
          event_key?: string | null;
          event_type?: string;
          id?: string;
          utm_campaign?: string | null;
          utm_medium?: string | null;
          utm_source?: string | null;
          visitor_id?: string;
        };
        Relationships: [];
      };
      site_activity_events: {
        Row: {
          action_label: string | null;
          event_type: string;
          id: string;
          ip_address: string | null;
          occurred_at: string;
          page_path: string;
          target_path: string | null;
          user_id: string | null;
          visitor_id: string;
        };
        Insert: {
          action_label?: string | null;
          event_type: string;
          id?: string;
          ip_address?: string | null;
          occurred_at?: string;
          page_path: string;
          target_path?: string | null;
          user_id?: string | null;
          visitor_id: string;
        };
        Update: {
          action_label?: string | null;
          event_type?: string;
          id?: string;
          ip_address?: string | null;
          occurred_at?: string;
          page_path?: string;
          target_path?: string | null;
          user_id?: string | null;
          visitor_id?: string;
        };
        Relationships: [];
      };
      acquisition_profiles: {
        Row: {
          admin_notes: string;
          application_id: string | null;
          consent_at: string;
          consent_version: string | null;
          contact: string;
          contact_type: string;
          created_at: string;
          source: NonNullable<Json>;
          stage: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          admin_notes?: string;
          application_id?: string | null;
          consent_at?: string;
          consent_version?: string | null;
          contact: string;
          contact_type: string;
          created_at?: string;
          source?: NonNullable<Json>;
          stage?: string;
          user_id: string;
        };
        Update: {
          admin_notes?: string;
          application_id?: string | null;
          consent_at?: string;
          consent_version?: string | null;
          contact?: string;
          contact_type?: string;
          created_at?: string;
          source?: NonNullable<Json>;
          stage?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "acquisition_profiles_consent_version_fkey";
            columns: ["consent_version"];
            isOneToOne: false;
            referencedRelation: "legal_versions";
            referencedColumns: ["id"];
          },
        ];
      };
      archie_request_stats: {
        Row: {
          created_at: string;
          id: number;
          input_tokens: number | null;
          lesson_id: string | null;
          model: string;
          output_tokens: number | null;
          provider: string;
          status: string;
          total_tokens: number | null;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: number;
          input_tokens?: number | null;
          lesson_id?: string | null;
          model: string;
          output_tokens?: number | null;
          provider: string;
          status: string;
          total_tokens?: number | null;
          user_id?: string | null;
        };
        Update: {
          created_at?: string;
          id?: number;
          input_tokens?: number | null;
          lesson_id?: string | null;
          model?: string;
          output_tokens?: number | null;
          provider?: string;
          status?: string;
          total_tokens?: number | null;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "archie_request_stats_lesson_id_fkey";
            columns: ["lesson_id"];
            isOneToOne: false;
            referencedRelation: "lessons";
            referencedColumns: ["id"];
          },
        ];
      };
      archie_settings: {
        Row: {
          api_key_mask: string;
          base_url: string;
          connection_checked_at: string | null;
          connection_error: string;
          connection_status: string;
          enabled: boolean;
          encrypted_api_key: string | null;
          first_lesson_greetings: NonNullable<Json>;
          greeting_messages: string[];
          id: boolean;
          max_history_messages: number;
          max_message_length: number;
          model: string;
          motivation_messages: NonNullable<Json>;
          name: string;
          provider: string;
          quick_actions_enabled: boolean;
          rate_limit_per_minute: number;
          regular_lesson_greetings: NonNullable<Json>;
          subtitle: string;
          system_prompt: string;
          timeout_ms: number;
          updated_at: string;
          updated_by: string | null;
          welcome_message: string;
        };
        ComputedFields: never;
        Insert: {
          api_key_mask?: string;
          base_url?: string;
          connection_checked_at?: string | null;
          connection_error?: string;
          connection_status?: string;
          enabled?: boolean;
          encrypted_api_key?: string | null;
          first_lesson_greetings?: NonNullable<Json>;
          greeting_messages?: string[];
          id?: boolean;
          max_history_messages?: number;
          max_message_length?: number;
          model?: string;
          motivation_messages?: NonNullable<Json>;
          name?: string;
          provider?: string;
          quick_actions_enabled?: boolean;
          rate_limit_per_minute?: number;
          regular_lesson_greetings?: NonNullable<Json>;
          subtitle?: string;
          system_prompt?: string;
          timeout_ms?: number;
          updated_at?: string;
          updated_by?: string | null;
          welcome_message?: string;
        };
        Update: {
          api_key_mask?: string;
          base_url?: string;
          connection_checked_at?: string | null;
          connection_error?: string;
          connection_status?: string;
          enabled?: boolean;
          encrypted_api_key?: string | null;
          first_lesson_greetings?: NonNullable<Json>;
          greeting_messages?: string[];
          id?: boolean;
          max_history_messages?: number;
          max_message_length?: number;
          model?: string;
          motivation_messages?: NonNullable<Json>;
          name?: string;
          provider?: string;
          quick_actions_enabled?: boolean;
          rate_limit_per_minute?: number;
          regular_lesson_greetings?: NonNullable<Json>;
          subtitle?: string;
          system_prompt?: string;
          timeout_ms?: number;
          updated_at?: string;
          updated_by?: string | null;
          welcome_message?: string;
        };
        Relationships: [];
      };
      certificates: {
        Row: {
          certificate_number: string;
          course_title: string;
          created_at: string;
          id: string;
          issued_at: string;
          mentor_name: string;
          revoked_at: string | null;
          student_name: string;
          updated_at: string;
          user_id: string;
          verification_code: string;
        };
        ComputedFields: never;
        Insert: {
          certificate_number: string;
          course_title?: string;
          created_at?: string;
          id?: string;
          issued_at?: string;
          mentor_name?: string;
          revoked_at?: string | null;
          student_name: string;
          updated_at?: string;
          user_id: string;
          verification_code: string;
        };
        Update: {
          certificate_number?: string;
          course_title?: string;
          created_at?: string;
          id?: string;
          issued_at?: string;
          mentor_name?: string;
          revoked_at?: string | null;
          student_name?: string;
          updated_at?: string;
          user_id?: string;
          verification_code?: string;
        };
        Relationships: [];
      };
      commerce_audit: {
        Row: {
          action: string;
          actor_id: string;
          created_at: string;
          details: NonNullable<Json>;
          id: number;
          subject_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_id: string;
          created_at?: string;
          details?: NonNullable<Json>;
          id?: never;
          subject_id?: string | null;
        };
        Update: {
          action?: string;
          actor_id?: string;
          created_at?: string;
          details?: NonNullable<Json>;
          id?: never;
          subject_id?: string | null;
        };
        Relationships: [];
      };
      commerce_settings: {
        Row: {
          approved_legal_version: string | null;
          benefits: string[];
          description: string;
          id: boolean;
          offer_visible: boolean;
          payment_enabled: boolean;
          payment_instructions: string;
          price_kopecks: number;
          qr_path: string | null;
          recipient: string;
          registration_enabled: boolean;
          sbp_url: string | null;
          title: string;
          trial_archie_daily_limit: number;
          trial_days: number[];
          trial_enabled: boolean;
          updated_at: string;
          welcome_message: string;
        };
        ComputedFields: never;
        Insert: {
          approved_legal_version?: string | null;
          benefits?: string[];
          description?: string;
          id?: boolean;
          offer_visible?: boolean;
          payment_enabled?: boolean;
          payment_instructions?: string;
          price_kopecks?: number;
          qr_path?: string | null;
          recipient?: string;
          registration_enabled?: boolean;
          sbp_url?: string | null;
          title?: string;
          trial_archie_daily_limit?: number;
          trial_days?: number[];
          trial_enabled?: boolean;
          updated_at?: string;
          welcome_message?: string;
        };
        Update: {
          approved_legal_version?: string | null;
          benefits?: string[];
          description?: string;
          id?: boolean;
          offer_visible?: boolean;
          payment_enabled?: boolean;
          payment_instructions?: string;
          price_kopecks?: number;
          qr_path?: string | null;
          recipient?: string;
          registration_enabled?: boolean;
          sbp_url?: string | null;
          title?: string;
          trial_archie_daily_limit?: number;
          trial_days?: number[];
          trial_enabled?: boolean;
          updated_at?: string;
          welcome_message?: string;
        };
        Relationships: [
          {
            foreignKeyName: "commerce_settings_approved_legal_version_fkey";
            columns: ["approved_legal_version"];
            isOneToOne: false;
            referencedRelation: "legal_versions";
            referencedColumns: ["id"];
          },
        ];
      };
      consultation_audit: {
        Row: {
          action: string;
          actor_id: string | null;
          consultation_id: string | null;
          created_at: string;
          details: NonNullable<Json>;
          id: number;
          slot_id: string | null;
          student_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_id?: string | null;
          consultation_id?: string | null;
          created_at?: string;
          details?: NonNullable<Json>;
          id?: never;
          slot_id?: string | null;
          student_id?: string | null;
        };
        Update: {
          action?: string;
          actor_id?: string | null;
          consultation_id?: string | null;
          created_at?: string;
          details?: NonNullable<Json>;
          id?: never;
          slot_id?: string | null;
          student_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "consultation_audit_consultation_id_fkey";
            columns: ["consultation_id"];
            isOneToOne: false;
            referencedRelation: "individual_consultations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "consultation_audit_slot_id_fkey";
            columns: ["slot_id"];
            isOneToOne: false;
            referencedRelation: "consultation_slots";
            referencedColumns: ["id"];
          },
        ];
      };
      consultation_settings: {
        Row: {
          cancellation_notice_hours: number;
          consultations_per_course: number;
          duration_minutes: number;
          id: boolean;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          cancellation_notice_hours?: number;
          consultations_per_course?: number;
          duration_minutes?: number;
          id?: boolean;
          updated_at?: string;
        };
        Update: {
          cancellation_notice_hours?: number;
          consultations_per_course?: number;
          duration_minutes?: number;
          id?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      consultation_slots: {
        Row: {
          created_at: string;
          created_by: string | null;
          ends_at: string;
          id: string;
          is_closed: boolean;
          starts_at: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          ends_at: string;
          id?: string;
          is_closed?: boolean;
          starts_at: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          ends_at?: string;
          id?: string;
          is_closed?: boolean;
          starts_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      course_applications: {
        Row: {
          consent_at: string;
          consent_version: string;
          contact: string;
          contact_type: string;
          created_at: string;
          id: string;
          name: string;
          normalized_contact: string;
          status: string;
          updated_at: string;
          utm_campaign: string | null;
          utm_content: string | null;
          utm_medium: string | null;
          utm_source: string | null;
          utm_term: string | null;
        };
        ComputedFields: never;
        Insert: {
          consent_at?: string;
          consent_version?: string;
          contact: string;
          contact_type: string;
          created_at?: string;
          id?: string;
          name: string;
          normalized_contact: string;
          status?: string;
          updated_at?: string;
          utm_campaign?: string | null;
          utm_content?: string | null;
          utm_medium?: string | null;
          utm_source?: string | null;
          utm_term?: string | null;
        };
        Update: {
          consent_at?: string;
          consent_version?: string;
          contact?: string;
          contact_type?: string;
          created_at?: string;
          id?: string;
          name?: string;
          normalized_contact?: string;
          status?: string;
          updated_at?: string;
          utm_campaign?: string | null;
          utm_content?: string | null;
          utm_medium?: string | null;
          utm_source?: string | null;
          utm_term?: string | null;
        };
        Relationships: [];
      };
      course_enrollments: {
        Row: {
          access_until: string | null;
          created_at: string;
          ends_at: string | null;
          group_id: string | null;
          kind: string;
          order_id: string | null;
          starts_at: string | null;
          status: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          access_until?: string | null;
          created_at?: string;
          ends_at?: string | null;
          group_id?: string | null;
          kind: string;
          order_id?: string | null;
          starts_at?: string | null;
          status: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          access_until?: string | null;
          created_at?: string;
          ends_at?: string | null;
          group_id?: string | null;
          kind?: string;
          order_id?: string | null;
          starts_at?: string | null;
          status?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "course_enrollments_group_id_fkey";
            columns: ["group_id"];
            isOneToOne: false;
            referencedRelation: "student_groups";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "course_enrollments_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: true;
            referencedRelation: "course_orders";
            referencedColumns: ["id"];
          },
        ];
      };
      course_feedback: {
        Row: {
          answers: NonNullable<Json>;
          created_at: string;
          id: string;
          status: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          answers: NonNullable<Json>;
          created_at?: string;
          id?: string;
          status?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          answers?: NonNullable<Json>;
          created_at?: string;
          id?: string;
          status?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      course_feedback_templates: {
        Row: {
          id: boolean;
          questions: NonNullable<Json>;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          id?: boolean;
          questions?: NonNullable<Json>;
          updated_at?: string;
        };
        Update: {
          id?: boolean;
          questions?: NonNullable<Json>;
          updated_at?: string;
        };
        Relationships: [];
      };
      course_invites: {
        Row: {
          created_at: string;
          created_by: string | null;
          email: string | null;
          expires_at: string | null;
          id: string;
          status: string;
          token_hash: string;
          updated_at: string;
          used_at: string | null;
          used_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          email?: string | null;
          expires_at?: string | null;
          id?: string;
          status?: string;
          token_hash: string;
          updated_at?: string;
          used_at?: string | null;
          used_by?: string | null;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          email?: string | null;
          expires_at?: string | null;
          id?: string;
          status?: string;
          token_hash?: string;
          updated_at?: string;
          used_at?: string | null;
          used_by?: string | null;
        };
        Relationships: [];
      };
      course_meetings: {
        Row: {
          archived_at: string | null;
          created_at: string;
          description: string;
          duration_minutes: number;
          id: string;
          is_published: boolean;
          meeting_url: string;
          position: number;
          recording_url: string | null;
          starts_at: string | null;
          status: string;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          created_at?: string;
          description?: string;
          duration_minutes?: number;
          id?: string;
          is_published?: boolean;
          meeting_url?: string;
          position?: number;
          recording_url?: string | null;
          starts_at?: string | null;
          status?: string;
          title?: string;
          updated_at?: string;
        };
        Update: {
          archived_at?: string | null;
          created_at?: string;
          description?: string;
          duration_minutes?: number;
          id?: string;
          is_published?: boolean;
          meeting_url?: string;
          position?: number;
          recording_url?: string | null;
          starts_at?: string | null;
          status?: string;
          title?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      course_orders: {
        Row: {
          access_revoked_at: string | null;
          access_revoked_by: string | null;
          admin_comment: string | null;
          admin_recorded: boolean;
          bank_reference: string | null;
          created_at: string;
          discount_kopecks: number;
          format: string;
          id: string;
          legal_version: string | null;
          order_number: number;
          paid_at: string | null;
          payment_details: string | null;
          price_kopecks: number;
          promo_code: string | null;
          proof_path: string | null;
          receipt_url: string | null;
          reported_at: string | null;
          request_id: string;
          reviewed_by: string | null;
          status: string;
          terms_accepted_at: string | null;
          total_kopecks: number | null;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          access_revoked_at?: string | null;
          access_revoked_by?: string | null;
          admin_comment?: string | null;
          admin_recorded?: boolean;
          bank_reference?: string | null;
          created_at?: string;
          discount_kopecks?: number;
          format: string;
          id?: string;
          legal_version?: string | null;
          order_number?: never;
          paid_at?: string | null;
          payment_details?: string | null;
          price_kopecks: number;
          promo_code?: string | null;
          proof_path?: string | null;
          receipt_url?: string | null;
          reported_at?: string | null;
          request_id: string;
          reviewed_by?: string | null;
          status?: string;
          terms_accepted_at?: string | null;
          total_kopecks?: never;
          user_id: string | null;
        };
        Update: {
          access_revoked_at?: string | null;
          access_revoked_by?: string | null;
          admin_comment?: string | null;
          admin_recorded?: boolean;
          bank_reference?: string | null;
          created_at?: string;
          discount_kopecks?: number;
          format?: string;
          id?: string;
          legal_version?: string | null;
          order_number?: never;
          paid_at?: string | null;
          payment_details?: string | null;
          price_kopecks?: number;
          promo_code?: string | null;
          proof_path?: string | null;
          receipt_url?: string | null;
          reported_at?: string | null;
          request_id?: string;
          reviewed_by?: string | null;
          status?: string;
          terms_accepted_at?: string | null;
          total_kopecks?: never;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "course_orders_legal_version_fkey";
            columns: ["legal_version"];
            isOneToOne: false;
            referencedRelation: "legal_versions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "course_orders_promo_code_fkey";
            columns: ["promo_code"];
            isOneToOne: false;
            referencedRelation: "promotion_codes";
            referencedColumns: ["code"];
          },
        ];
      };
      course_payment_requests: {
        Row: {
          created_at: string;
          id: string;
          price_kopecks: number;
          reviewed_at: string | null;
          reviewed_by: string | null;
          status: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          price_kopecks: number;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          status?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          price_kopecks?: number;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          status?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      final_quiz_settings: {
        Row: {
          bank_questions: Json | null;
          duration_minutes: number;
          id: boolean;
          intro_video_url: string | null;
          max_attempts: number;
          passing_percent: number;
          questions_per_attempt: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          bank_questions?: Json | null;
          duration_minutes?: number;
          id?: boolean;
          intro_video_url?: string | null;
          max_attempts?: number;
          passing_percent?: number;
          questions_per_attempt?: number;
          updated_at?: string;
        };
        Update: {
          bank_questions?: Json | null;
          duration_minutes?: number;
          id?: boolean;
          intro_video_url?: string | null;
          max_attempts?: number;
          passing_percent?: number;
          questions_per_attempt?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      group_students: {
        Row: {
          created_at: string;
          group_id: string;
          student_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          group_id: string;
          student_id: string;
        };
        Update: {
          created_at?: string;
          group_id?: string;
          student_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "group_students_group_id_fkey";
            columns: ["group_id"];
            isOneToOne: false;
            referencedRelation: "student_groups";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "group_students_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      homework_messages: {
        Row: {
          attachments: NonNullable<Json>;
          author_id: string | null;
          author_role: string;
          body: string;
          created_at: string;
          id: string;
          submission_id: string;
        };
        ComputedFields: never;
        Insert: {
          attachments?: NonNullable<Json>;
          author_id?: string | null;
          author_role: string;
          body?: string;
          created_at?: string;
          id?: string;
          submission_id: string;
        };
        Update: {
          attachments?: NonNullable<Json>;
          author_id?: string | null;
          author_role?: string;
          body?: string;
          created_at?: string;
          id?: string;
          submission_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "homework_messages_submission_id_fkey";
            columns: ["submission_id"];
            isOneToOne: false;
            referencedRelation: "homework_submissions";
            referencedColumns: ["id"];
          },
        ];
      };
      homework_submissions: {
        Row: {
          content: string;
          created_at: string;
          feedback: string | null;
          id: string;
          lesson_id: string;
          reviewed_at: string | null;
          reviewed_by: string | null;
          status: Database["public"]["Enums"]["homework_status"];
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          content?: string;
          created_at?: string;
          feedback?: string | null;
          id?: string;
          lesson_id: string;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          status?: Database["public"]["Enums"]["homework_status"];
          updated_at?: string;
          user_id: string;
        };
        Update: {
          content?: string;
          created_at?: string;
          feedback?: string | null;
          id?: string;
          lesson_id?: string;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          status?: Database["public"]["Enums"]["homework_status"];
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "homework_submissions_lesson_id_fkey";
            columns: ["lesson_id"];
            isOneToOne: false;
            referencedRelation: "lessons";
            referencedColumns: ["id"];
          },
        ];
      };
      individual_consultations: {
        Row: {
          booked_by: string | null;
          cancelled_at: string | null;
          created_at: string;
          credit_deducted: boolean;
          id: string;
          meeting_url: string;
          slot_id: string;
          status: string;
          student_id: string;
          topic: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          booked_by?: string | null;
          cancelled_at?: string | null;
          created_at?: string;
          credit_deducted?: boolean;
          id?: string;
          meeting_url?: string;
          slot_id: string;
          status?: string;
          student_id: string;
          topic?: string;
          updated_at?: string;
        };
        Update: {
          booked_by?: string | null;
          cancelled_at?: string | null;
          created_at?: string;
          credit_deducted?: boolean;
          id?: string;
          meeting_url?: string;
          slot_id?: string;
          status?: string;
          student_id?: string;
          topic?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "individual_consultations_slot_id_fkey";
            columns: ["slot_id"];
            isOneToOne: false;
            referencedRelation: "consultation_slots";
            referencedColumns: ["id"];
          },
        ];
      };
      legal_versions: {
        Row: {
          approved_at: string | null;
          approved_by: string | null;
          created_at: string;
          documents: NonNullable<Json>;
          id: string;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          approved_at?: string | null;
          approved_by?: string | null;
          created_at?: string;
          documents?: NonNullable<Json>;
          id?: string;
          title: string;
        };
        Update: {
          approved_at?: string | null;
          approved_by?: string | null;
          created_at?: string;
          documents?: NonNullable<Json>;
          id?: string;
          title?: string;
        };
        Relationships: [];
      };
      lesson_block_progress: {
        Row: {
          block_id: string;
          completed_at: string;
          id: string;
          lesson_id: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          block_id: string;
          completed_at?: string;
          id?: string;
          lesson_id: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          block_id?: string;
          completed_at?: string;
          id?: string;
          lesson_id?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "lesson_block_progress_block_id_fkey";
            columns: ["block_id"];
            isOneToOne: false;
            referencedRelation: "lesson_blocks";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "lesson_block_progress_lesson_id_fkey";
            columns: ["lesson_id"];
            isOneToOne: false;
            referencedRelation: "lessons";
            referencedColumns: ["id"];
          },
        ];
      };
      lesson_blocks: {
        Row: {
          block_type: string;
          content: NonNullable<Json>;
          created_at: string;
          id: string;
          lesson_id: string;
          position: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          block_type: string;
          content?: NonNullable<Json>;
          created_at?: string;
          id?: string;
          lesson_id: string;
          position: number;
          updated_at?: string;
        };
        Update: {
          block_type?: string;
          content?: NonNullable<Json>;
          created_at?: string;
          id?: string;
          lesson_id?: string;
          position?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "lesson_blocks_lesson_id_fkey";
            columns: ["lesson_id"];
            isOneToOne: false;
            referencedRelation: "lessons";
            referencedColumns: ["id"];
          },
        ];
      };
      lesson_feedback: {
        Row: {
          answers: NonNullable<Json>;
          comment: string | null;
          created_at: string;
          difficulty: string;
          id: string;
          lesson_id: string;
          rating: number;
          status: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          answers: NonNullable<Json>;
          comment?: string | null;
          created_at?: string;
          difficulty: string;
          id?: string;
          lesson_id: string;
          rating: number;
          status?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          answers?: NonNullable<Json>;
          comment?: string | null;
          created_at?: string;
          difficulty?: string;
          id?: string;
          lesson_id?: string;
          rating?: number;
          status?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "lesson_feedback_lesson_id_fkey";
            columns: ["lesson_id"];
            isOneToOne: false;
            referencedRelation: "lessons";
            referencedColumns: ["id"];
          },
        ];
      };
      lesson_feedback_course_settings: {
        Row: {
          allow_feedback_skip_by_default: boolean;
          course_feedback_required_by_default: boolean;
          enabled_by_default: boolean;
          id: boolean;
          required_by_default: boolean;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          allow_feedback_skip_by_default?: boolean;
          course_feedback_required_by_default?: boolean;
          enabled_by_default?: boolean;
          id?: boolean;
          required_by_default?: boolean;
          updated_at?: string;
        };
        Update: {
          allow_feedback_skip_by_default?: boolean;
          course_feedback_required_by_default?: boolean;
          enabled_by_default?: boolean;
          id?: boolean;
          required_by_default?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      lesson_feedback_settings: {
        Row: {
          lesson_id: string;
          questions: NonNullable<Json>;
          required_override: boolean | null;
          updated_at: string;
          use_common_template: boolean;
        };
        ComputedFields: never;
        Insert: {
          lesson_id: string;
          questions?: NonNullable<Json>;
          required_override?: boolean | null;
          updated_at?: string;
          use_common_template?: boolean;
        };
        Update: {
          lesson_id?: string;
          questions?: NonNullable<Json>;
          required_override?: boolean | null;
          updated_at?: string;
          use_common_template?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "lesson_feedback_settings_lesson_id_fkey";
            columns: ["lesson_id"];
            isOneToOne: true;
            referencedRelation: "lessons";
            referencedColumns: ["id"];
          },
        ];
      };
      lesson_feedback_skips: {
        Row: {
          created_at: string;
          lesson_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          lesson_id: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          lesson_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "lesson_feedback_skips_lesson_id_fkey";
            columns: ["lesson_id"];
            isOneToOne: false;
            referencedRelation: "lessons";
            referencedColumns: ["id"];
          },
        ];
      };
      lesson_feedback_templates: {
        Row: {
          id: boolean;
          questions: NonNullable<Json>;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          id?: boolean;
          questions?: NonNullable<Json>;
          updated_at?: string;
        };
        Update: {
          id?: boolean;
          questions?: NonNullable<Json>;
          updated_at?: string;
        };
        Relationships: [];
      };
      lesson_progress: {
        Row: {
          completed: boolean;
          completed_at: string | null;
          created_at: string;
          id: string;
          lesson_id: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          completed?: boolean;
          completed_at?: string | null;
          created_at?: string;
          id?: string;
          lesson_id: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          completed?: boolean;
          completed_at?: string | null;
          created_at?: string;
          id?: string;
          lesson_id?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "lesson_progress_lesson_id_fkey";
            columns: ["lesson_id"];
            isOneToOne: false;
            referencedRelation: "lessons";
            referencedColumns: ["id"];
          },
        ];
      };
      lesson_question_answers: {
        Row: {
          answered_at: string;
          block_id: string;
          correct_indexes: number[];
          id: string;
          is_correct: boolean;
          lesson_id: string;
          options: string[];
          question_text: string;
          selected_indexes: number[];
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          answered_at?: string;
          block_id: string;
          correct_indexes: number[];
          id?: string;
          is_correct: boolean;
          lesson_id: string;
          options: string[];
          question_text: string;
          selected_indexes: number[];
          user_id: string;
        };
        Update: {
          answered_at?: string;
          block_id?: string;
          correct_indexes?: number[];
          id?: string;
          is_correct?: boolean;
          lesson_id?: string;
          options?: string[];
          question_text?: string;
          selected_indexes?: number[];
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "lesson_question_answers_block_id_fkey";
            columns: ["block_id"];
            isOneToOne: false;
            referencedRelation: "lesson_blocks";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "lesson_question_answers_lesson_id_fkey";
            columns: ["lesson_id"];
            isOneToOne: false;
            referencedRelation: "lessons";
            referencedColumns: ["id"];
          },
        ];
      };
      lessons: {
        Row: {
          content_md: string;
          created_at: string;
          day_number: number;
          description: string;
          homework_md: string;
          id: string;
          title: string;
          updated_at: string;
          video_url: string | null;
        };
        ComputedFields: never;
        Insert: {
          content_md?: string;
          created_at?: string;
          day_number: number;
          description?: string;
          homework_md?: string;
          id?: string;
          title: string;
          updated_at?: string;
          video_url?: string | null;
        };
        Update: {
          content_md?: string;
          created_at?: string;
          day_number?: number;
          description?: string;
          homework_md?: string;
          id?: string;
          title?: string;
          updated_at?: string;
          video_url?: string | null;
        };
        Relationships: [];
      };
      meeting_groups: {
        Row: {
          created_at: string;
          group_id: string;
          meeting_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          group_id: string;
          meeting_id: string;
        };
        Update: {
          created_at?: string;
          group_id?: string;
          meeting_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "meeting_groups_group_id_fkey";
            columns: ["group_id"];
            isOneToOne: false;
            referencedRelation: "student_groups";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "meeting_groups_meeting_id_fkey";
            columns: ["meeting_id"];
            isOneToOne: false;
            referencedRelation: "course_meetings";
            referencedColumns: ["id"];
          },
        ];
      };
      meeting_students: {
        Row: {
          created_at: string;
          meeting_id: string;
          student_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          meeting_id: string;
          student_id: string;
        };
        Update: {
          created_at?: string;
          meeting_id?: string;
          student_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "meeting_students_meeting_id_fkey";
            columns: ["meeting_id"];
            isOneToOne: false;
            referencedRelation: "course_meetings";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "meeting_students_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      mentor_conversations: {
        Row: {
          archived_at: string | null;
          created_at: string;
          guest_email: string | null;
          guest_name: string | null;
          guest_token_hash: string | null;
          id: string;
          last_message_at: string | null;
          student_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          created_at?: string;
          guest_email?: string | null;
          guest_name?: string | null;
          guest_token_hash?: string | null;
          id?: string;
          last_message_at?: string | null;
          student_id?: string | null;
        };
        Update: {
          archived_at?: string | null;
          created_at?: string;
          guest_email?: string | null;
          guest_name?: string | null;
          guest_token_hash?: string | null;
          id?: string;
          last_message_at?: string | null;
          student_id?: string | null;
        };
        Relationships: [];
      };
      mentor_messages: {
        Row: {
          attachment_path: string | null;
          attachments: Json;
          body: string;
          client_request_id: string;
          conversation_id: string;
          created_at: string;
          id: string;
          read_at: string | null;
          sender_id: string | null;
          sender_name: string | null;
          sender_role: string;
        };
        ComputedFields: never;
        Insert: {
          attachment_path?: string | null;
          attachments?: Json;
          body: string;
          client_request_id: string;
          conversation_id: string;
          created_at?: string;
          id?: string;
          read_at?: string | null;
          sender_id?: string | null;
          sender_name?: string | null;
          sender_role?: string;
        };
        Update: {
          attachment_path?: string | null;
          attachments?: Json;
          body?: string;
          client_request_id?: string;
          conversation_id?: string;
          created_at?: string;
          id?: string;
          read_at?: string | null;
          sender_id?: string | null;
          sender_name?: string | null;
          sender_role?: string;
        };
        Relationships: [
          {
            foreignKeyName: "mentor_messages_conversation_id_fkey";
            columns: ["conversation_id"];
            isOneToOne: false;
            referencedRelation: "mentor_conversations";
            referencedColumns: ["id"];
          },
        ];
      };
      chat_email_outbox: {
        Row: {
          attempts: number;
          available_at: string;
          conversation_id: string;
          created_at: string;
          group_key: string;
          id: string;
          last_error: string | null;
          message_count: number;
          message_preview: string;
          recipient_email: string;
          recipient_kind: "admin" | "guest" | "student";
          sender_name: string;
          status: string;
          updated_at: string;
        };
        Insert: {
          attempts?: number;
          available_at?: string;
          conversation_id: string;
          created_at?: string;
          group_key: string;
          id?: string;
          last_error?: string | null;
          message_count?: number;
          message_preview: string;
          recipient_email: string;
          recipient_kind: "admin" | "guest" | "student";
          sender_name: string;
          status?: string;
          updated_at?: string;
        };
        Update: {
          attempts?: number;
          available_at?: string;
          conversation_id?: string;
          created_at?: string;
          group_key?: string;
          id?: string;
          last_error?: string | null;
          message_count?: number;
          message_preview?: string;
          recipient_email?: string;
          recipient_kind?: "admin" | "guest" | "student";
          sender_name?: string;
          status?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      notifications: {
        Row: {
          body: string;
          created_at: string;
          event_key: string;
          id: string;
          link: string;
          metadata: NonNullable<Json>;
          read_at: string | null;
          recipient_user_id: string;
          title: string;
          type: string;
        };
        ComputedFields: never;
        Insert: {
          body?: string;
          created_at?: string;
          event_key: string;
          id?: string;
          link: string;
          metadata?: NonNullable<Json>;
          read_at?: string | null;
          recipient_user_id: string;
          title: string;
          type: string;
        };
        Update: {
          body?: string;
          created_at?: string;
          event_key?: string;
          id?: string;
          link?: string;
          metadata?: NonNullable<Json>;
          read_at?: string | null;
          recipient_user_id?: string;
          title?: string;
          type?: string;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          archived_at: string | null;
          archived_by: string | null;
          archived_by_group_id: string | null;
          avatar_url: string | null;
          course_start_at: string | null;
          created_at: string;
          full_name: string | null;
          id: string;
          login: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          archived_by?: string | null;
          archived_by_group_id?: string | null;
          avatar_url?: string | null;
          course_start_at?: string | null;
          created_at?: string;
          full_name?: string | null;
          id: string;
          login: string;
          updated_at?: string;
        };
        Update: {
          archived_at?: string | null;
          archived_by?: string | null;
          archived_by_group_id?: string | null;
          avatar_url?: string | null;
          course_start_at?: string | null;
          created_at?: string;
          full_name?: string | null;
          id?: string;
          login?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "profiles_archived_by_group_id_fkey";
            columns: ["archived_by_group_id"];
            isOneToOne: false;
            referencedRelation: "student_groups";
            referencedColumns: ["id"];
          },
        ];
      };
      promotion_codes: {
        Row: {
          code: string;
          discount_kopecks: number;
          enabled: boolean;
          expires_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          discount_kopecks: number;
          enabled?: boolean;
          expires_at?: string | null;
        };
        Update: {
          code?: string;
          discount_kopecks?: number;
          enabled?: boolean;
          expires_at?: string | null;
        };
        Relationships: [];
      };
      quiz_attempts: {
        Row: {
          answers: NonNullable<Json>;
          created_at: string;
          disqualified: boolean;
          finished_at: string | null;
          id: string;
          lesson_id: string;
          passed: boolean | null;
          percentage: number | null;
          question_order: NonNullable<Json>;
          score: number | null;
          started_at: string;
          timed_out: boolean;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          answers?: NonNullable<Json>;
          created_at?: string;
          disqualified?: boolean;
          finished_at?: string | null;
          id?: string;
          lesson_id: string;
          passed?: boolean | null;
          percentage?: number | null;
          question_order: NonNullable<Json>;
          score?: number | null;
          started_at?: string;
          timed_out?: boolean;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          answers?: NonNullable<Json>;
          created_at?: string;
          disqualified?: boolean;
          finished_at?: string | null;
          id?: string;
          lesson_id?: string;
          passed?: boolean | null;
          percentage?: number | null;
          question_order?: NonNullable<Json>;
          score?: number | null;
          started_at?: string;
          timed_out?: boolean;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "quiz_attempts_lesson_id_fkey";
            columns: ["lesson_id"];
            isOneToOne: false;
            referencedRelation: "lessons";
            referencedColumns: ["id"];
          },
        ];
      };
      sql_sandbox_attempts: {
        Row: {
          block_id: string;
          created_at: string;
          feedback: string;
          id: string;
          lesson_id: string;
          passed: boolean;
          passed_at: string | null;
          query_text: string;
          result_columns: NonNullable<Json>;
          result_rows: NonNullable<Json>;
          task_id: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          block_id: string;
          created_at?: string;
          feedback?: string;
          id?: string;
          lesson_id: string;
          passed?: boolean;
          passed_at?: string | null;
          query_text?: string;
          result_columns?: NonNullable<Json>;
          result_rows?: NonNullable<Json>;
          task_id: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          block_id?: string;
          created_at?: string;
          feedback?: string;
          id?: string;
          lesson_id?: string;
          passed?: boolean;
          passed_at?: string | null;
          query_text?: string;
          result_columns?: NonNullable<Json>;
          result_rows?: NonNullable<Json>;
          task_id?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "sql_sandbox_attempts_block_id_fkey";
            columns: ["block_id"];
            isOneToOne: false;
            referencedRelation: "lesson_blocks";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "sql_sandbox_attempts_lesson_id_fkey";
            columns: ["lesson_id"];
            isOneToOne: false;
            referencedRelation: "lessons";
            referencedColumns: ["id"];
          },
        ];
      };
      student_groups: {
        Row: {
          allow_feedback_skip: boolean;
          archived_at: string | null;
          archived_by: string | null;
          course_feedback_required: boolean;
          created_at: string;
          description: string;
          id: string;
          lesson_feedback_required: boolean;
          name: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          allow_feedback_skip?: boolean;
          archived_at?: string | null;
          archived_by?: string | null;
          course_feedback_required?: boolean;
          created_at?: string;
          description?: string;
          id?: string;
          lesson_feedback_required?: boolean;
          name: string;
          updated_at?: string;
        };
        Update: {
          allow_feedback_skip?: boolean;
          archived_at?: string | null;
          archived_by?: string | null;
          course_feedback_required?: boolean;
          created_at?: string;
          description?: string;
          id?: string;
          lesson_feedback_required?: boolean;
          name?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      user_roles: {
        Row: {
          created_at: string;
          id: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          role?: Database["public"]["Enums"]["app_role"];
          user_id?: string;
        };
        Relationships: [];
      };
      web_push_subscriptions: {
        Row: {
          auth: string;
          created_at: string;
          endpoint: string;
          id: string;
          p256dh: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          auth: string;
          created_at?: string;
          endpoint: string;
          id?: string;
          p256dh: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          auth?: string;
          created_at?: string;
          endpoint?: string;
          id?: string;
          p256dh?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      admin_mentor_chat_summaries: {
        Args: { p_conversation_ids: string[] };
        Returns: {
          conversation_id: string;
          latest_message_id: string | null;
          latest_sender_role: string | null;
          latest_sender_name: string | null;
          latest_body: string | null;
          latest_created_at: string | null;
          latest_read_at: string | null;
          unread_count: number;
        }[];
      };
      admin_archive_course_meeting: {
        Args: { p_actor_id: string; p_meeting_id: string };
        Returns: undefined;
      };
      admin_archive_student_group: {
        Args: { p_actor_id: string; p_group_id: string };
        Returns: number;
      };
      admin_archive_students: {
        Args: { p_actor_id: string; p_student_ids: string[] };
        Returns: number;
      };
      admin_book_consultation_slot: {
        Args: {
          p_actor_id: string;
          p_slot_id: string;
          p_student_id: string;
          p_topic?: string;
        };
        Returns: string;
      };
      admin_import_lesson_package: {
        Args: {
          p_blocks: Json;
          p_content_md: string;
          p_day_number: number;
          p_description: string;
          p_existing_lesson_id: string;
          p_homework_md: string;
          p_mode: string;
          p_title: string;
          p_video_url: string;
        };
        Returns: string;
      };
      admin_import_lesson_package_once: {
        Args: {
          p_blocks: Json;
          p_content_md: string;
          p_day_number: number;
          p_description: string;
          p_existing_lesson_id: string;
          p_homework_md: string;
          p_mode: string;
          p_request_id: string;
          p_title: string;
          p_video_url: string;
        };
        Returns: string;
      };
      admin_restore_student_group: {
        Args: { p_actor_id: string; p_group_id: string };
        Returns: number;
      };
      admin_restore_students: {
        Args: { p_actor_id: string; p_student_ids: string[] };
        Returns: number;
      };
      admin_save_course_meeting: {
        Args: {
          p_actor_id: string;
          p_description: string;
          p_duration_minutes: number;
          p_group_ids: string[];
          p_id: string;
          p_is_published: boolean;
          p_meeting_url: string;
          p_recording_url: string;
          p_starts_at: string;
          p_student_ids: string[];
          p_title: string;
        };
        Returns: string;
      };
      admin_save_lesson_package: {
        Args: {
          p_blocks: Json;
          p_content_md: string;
          p_day_number: number;
          p_description: string;
          p_homework_md: string;
          p_lesson_id: string;
          p_title: string;
          p_video_url: string;
        };
        Returns: string;
      };
      admin_set_consultation_slot: {
        Args: {
          p_actor_id: string;
          p_ends_at: string;
          p_is_closed: boolean;
          p_slot_id: string;
          p_starts_at: string;
        };
        Returns: undefined;
      };
      admin_set_student_full_payment: {
        Args: { p_actor_id: string; p_paid: boolean; p_student_id: string };
        Returns: Json;
      };
      admin_update_consultation: {
        Args: {
          p_actor_id: string;
          p_charge_no_show?: boolean;
          p_consultation_id: string;
          p_meeting_url: string;
          p_slot_id: string;
          p_status: string;
        };
        Returns: undefined;
      };
      book_consultation_slot: {
        Args: { p_slot_id: string; p_topic?: string };
        Returns: string;
      };
      cancel_consultation: {
        Args: { p_consultation_id: string };
        Returns: undefined;
      };
      confirm_course_order: {
        Args: { p_actor_id: string; p_order_id: string };
        Returns: {
          access_revoked_at: string | null;
          access_revoked_by: string | null;
          admin_comment: string | null;
          admin_recorded: boolean;
          bank_reference: string | null;
          created_at: string;
          discount_kopecks: number;
          format: string;
          id: string;
          legal_version: string | null;
          order_number: number;
          paid_at: string | null;
          payment_details: string | null;
          price_kopecks: number;
          promo_code: string | null;
          proof_path: string | null;
          receipt_url: string | null;
          reported_at: string | null;
          request_id: string;
          reviewed_by: string | null;
          status: string;
          terms_accepted_at: string | null;
          total_kopecks: number | null;
          user_id: string;
        };
        SetofOptions: {
          from: "*";
          to: "course_orders";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      default_course_feedback_questions: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      default_lesson_feedback_questions: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"];
          _user_id: string;
        };
        Returns: boolean;
      };
      reschedule_consultation: {
        Args: { p_consultation_id: string; p_new_slot_id: string };
        Returns: undefined;
      };
      reserve_archie_request: {
        Args: {
          p_lesson_id: string;
          p_limit: number;
          p_model: string;
          p_provider: string;
          p_user_id: string;
        };
        Returns: number;
      };
      reserve_free_lesson_archie_question: {
        Args: { p_limit: number; p_visitor_id: string };
        Returns: boolean;
      };
      reserve_course_application_attempt: {
        Args: { p_ip_hash: string };
        Returns: boolean;
      };
    };
    Enums: {
      app_role: "admin" | "student";
      homework_status: "pending" | "approved" | "rejected" | "awaiting_mentor";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "student"],
      homework_status: ["pending", "approved", "rejected", "awaiting_mentor"],
    },
  },
} as const;
