export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: { extensions?: Json; operationName?: string; query?: string; variables?: Json };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      ai_usage: {
        Row: {
          event_id: string | null;
          feature: string;
          id: string;
          organizer_id: string;
          period_start: string;
          updated_at: string;
          used: number;
        };
        ComputedFields: never;
        Insert: {
          event_id?: string | null;
          feature: string;
          id?: string;
          organizer_id: string;
          period_start: string;
          updated_at?: string;
          used?: number;
        };
        Update: {
          event_id?: string | null;
          feature?: string;
          id?: string;
          organizer_id?: string;
          period_start?: string;
          updated_at?: string;
          used?: number;
        };
        Relationships: [];
      };
      access_grants: {
        Row: {
          created_at: string;
          expires_at: string | null;
          granted_by: string | null;
          grantee_user_id: string;
          id: string;
          invite_sent_at: string | null;
          invite_token_hash: string | null;
          permissions: string[];
          revoked_at: string | null;
          scope_id: string;
          scope_type: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          expires_at?: string | null;
          granted_by?: string | null;
          grantee_user_id: string;
          id?: string;
          invite_sent_at?: string | null;
          invite_token_hash?: string | null;
          permissions?: string[];
          revoked_at?: string | null;
          scope_id: string;
          scope_type: string;
        };
        Update: {
          created_at?: string;
          expires_at?: string | null;
          granted_by?: string | null;
          grantee_user_id?: string;
          id?: string;
          invite_sent_at?: string | null;
          invite_token_hash?: string | null;
          permissions?: string[];
          revoked_at?: string | null;
          scope_id?: string;
          scope_type?: string;
        };
        Relationships: [
          {
            foreignKeyName: "access_grants_granted_by_fkey";
            columns: ["granted_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "access_grants_grantee_user_id_fkey";
            columns: ["grantee_user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      announcement_deliveries: {
        Row: {
          announcement_id: string;
          channel: string;
          created_at: string;
          display_name: string;
          email: string;
          error: string | null;
          id: string;
          sent_at: string | null;
          status: string;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          announcement_id: string;
          channel: string;
          created_at?: string;
          display_name?: string;
          email?: string;
          error?: string | null;
          id?: string;
          sent_at?: string | null;
          status?: string;
          user_id?: string | null;
        };
        Update: {
          announcement_id?: string;
          channel?: string;
          created_at?: string;
          display_name?: string;
          email?: string;
          error?: string | null;
          id?: string;
          sent_at?: string | null;
          status?: string;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "announcement_deliveries_announcement_id_fkey";
            columns: ["announcement_id"];
            isOneToOne: false;
            referencedRelation: "org_announcements";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "announcement_deliveries_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      applicants: {
        Row: {
          applied_at: string | null;
          email: string | null;
          extra: Json | null;
          form_id: string;
          id: string;
          interview_at: string | null;
          interview_notes: string | null;
          position_id: string | null;
          responses: Json | null;
          status: string | null;
          team_id: string;
        };
        ComputedFields: never;
        Insert: {
          applied_at?: string | null;
          email?: string | null;
          extra?: Json | null;
          form_id: string;
          id?: string;
          interview_at?: string | null;
          interview_notes?: string | null;
          position_id?: string | null;
          responses?: Json | null;
          status?: string | null;
          team_id: string;
        };
        Update: {
          applied_at?: string | null;
          email?: string | null;
          extra?: Json | null;
          form_id?: string;
          id?: string;
          interview_at?: string | null;
          interview_notes?: string | null;
          position_id?: string | null;
          responses?: Json | null;
          status?: string | null;
          team_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "applicants_form_id_fkey";
            columns: ["form_id"];
            isOneToOne: false;
            referencedRelation: "recruitment_forms";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "applicants_position_id_fkey";
            columns: ["position_id"];
            isOneToOne: false;
            referencedRelation: "team_positions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "applicants_team_id_fkey";
            columns: ["team_id"];
            isOneToOne: false;
            referencedRelation: "teams";
            referencedColumns: ["id"];
          },
        ];
      };
      attendee_import_batches: {
        Row: {
          created_at: string;
          created_by: string | null;
          event_id: string;
          id: string;
          organizer_id: string | null;
          registration_ids: string[];
          team_ids: string[];
          undo_summary: Json | null;
          undone_at: string | null;
          updates: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          event_id: string;
          id: string;
          organizer_id?: string | null;
          registration_ids?: string[];
          team_ids?: string[];
          undo_summary?: Json | null;
          undone_at?: string | null;
          updates?: NonNullable<Json>;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          event_id?: string;
          id?: string;
          organizer_id?: string | null;
          registration_ids?: string[];
          team_ids?: string[];
          undo_summary?: Json | null;
          undone_at?: string | null;
          updates?: NonNullable<Json>;
        };
        Relationships: [
          {
            foreignKeyName: "attendee_import_batches_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "attendee_import_batches_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
        ];
      };
      attendee_profiles: {
        Row: {
          attendance_rate: number | null;
          average_rating_given: number | null;
          department: string | null;
          events_attended: number | null;
          events_registered: number | null;
          extra: Json | null;
          graduation_year: number | null;
          interests: string[] | null;
          is_student_verified: boolean | null;
          is_test: boolean;
          networking_connections: number | null;
          skills: string[] | null;
          social_links: Json | null;
          student_id: string | null;
          total_certificates_earned: number | null;
          total_hours_spent: number | null;
          total_reviews_written: number | null;
          university: string | null;
          updated_at: string | null;
          user_id: string;
          verification_method: string | null;
        };
        ComputedFields: never;
        Insert: {
          attendance_rate?: number | null;
          average_rating_given?: number | null;
          department?: string | null;
          events_attended?: number | null;
          events_registered?: number | null;
          extra?: Json | null;
          graduation_year?: number | null;
          interests?: string[] | null;
          is_student_verified?: boolean | null;
          is_test?: boolean;
          networking_connections?: number | null;
          skills?: string[] | null;
          social_links?: Json | null;
          student_id?: string | null;
          total_certificates_earned?: number | null;
          total_hours_spent?: number | null;
          total_reviews_written?: number | null;
          university?: string | null;
          updated_at?: string | null;
          user_id: string;
          verification_method?: string | null;
        };
        Update: {
          attendance_rate?: number | null;
          average_rating_given?: number | null;
          department?: string | null;
          events_attended?: number | null;
          events_registered?: number | null;
          extra?: Json | null;
          graduation_year?: number | null;
          interests?: string[] | null;
          is_student_verified?: boolean | null;
          is_test?: boolean;
          networking_connections?: number | null;
          skills?: string[] | null;
          social_links?: Json | null;
          student_id?: string | null;
          total_certificates_earned?: number | null;
          total_hours_spent?: number | null;
          total_reviews_written?: number | null;
          university?: string | null;
          updated_at?: string | null;
          user_id?: string;
          verification_method?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "attendee_profiles_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      badge_meetups: {
        Row: {
          badge_tier_id: string;
          created_at: string | null;
          description: string | null;
          id: string;
          linked_event_id: string | null;
          location: string | null;
          scheduled_at: string | null;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          badge_tier_id: string;
          created_at?: string | null;
          description?: string | null;
          id?: string;
          linked_event_id?: string | null;
          location?: string | null;
          scheduled_at?: string | null;
          title: string;
        };
        Update: {
          badge_tier_id?: string;
          created_at?: string | null;
          description?: string | null;
          id?: string;
          linked_event_id?: string | null;
          location?: string | null;
          scheduled_at?: string | null;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: "badge_meetups_badge_tier_id_fkey";
            columns: ["badge_tier_id"];
            isOneToOne: false;
            referencedRelation: "badge_tiers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "badge_meetups_linked_event_id_fkey";
            columns: ["linked_event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
        ];
      };
      badge_tiers: {
        Row: {
          applies_to: string[] | null;
          default_discount_pct: number | null;
          id: string;
          key: string;
          label: string;
          requirement_description: string | null;
          sort_order: number | null;
        };
        ComputedFields: never;
        Insert: {
          applies_to?: string[] | null;
          default_discount_pct?: number | null;
          id?: string;
          key: string;
          label: string;
          requirement_description?: string | null;
          sort_order?: number | null;
        };
        Update: {
          applies_to?: string[] | null;
          default_discount_pct?: number | null;
          id?: string;
          key?: string;
          label?: string;
          requirement_description?: string | null;
          sort_order?: number | null;
        };
        Relationships: [];
      };
      bookings: {
        Row: {
          actual_delivery_time: string | null;
          cancelled_at: string | null;
          completed_at: string | null;
          confirmed_at: string | null;
          contract_signed: boolean | null;
          contract_signed_at: string | null;
          contract_signed_by_organizer: boolean | null;
          contract_signed_by_vendor: boolean | null;
          contract_url: string | null;
          created_at: string | null;
          currency: string | null;
          delivery_notes: string | null;
          event_id: string;
          extra: Json | null;
          id: string;
          invoice_pdf_url: string | null;
          negotiation_messages: Json | null;
          organizer_id: string;
          organizer_rating: number | null;
          platform_commission: number | null;
          platform_commission_pct: number | null;
          quote: Json | null;
          quote_pdf_url: string | null;
          receipt_pdf_url: string | null;
          requirements: Json | null;
          scheduled_date: string | null;
          scheduled_time: string | null;
          service_type: string | null;
          setup_completed: boolean | null;
          status: string;
          status_history: Json | null;
          teardown_completed: boolean | null;
          total_amount: number | null;
          updated_at: string | null;
          vendor_id: string;
          vendor_rating: number | null;
          vendor_receives: number | null;
        };
        ComputedFields: never;
        Insert: {
          actual_delivery_time?: string | null;
          cancelled_at?: string | null;
          completed_at?: string | null;
          confirmed_at?: string | null;
          contract_signed?: boolean | null;
          contract_signed_at?: string | null;
          contract_signed_by_organizer?: boolean | null;
          contract_signed_by_vendor?: boolean | null;
          contract_url?: string | null;
          created_at?: string | null;
          currency?: string | null;
          delivery_notes?: string | null;
          event_id: string;
          extra?: Json | null;
          id?: string;
          invoice_pdf_url?: string | null;
          negotiation_messages?: Json | null;
          organizer_id: string;
          organizer_rating?: number | null;
          platform_commission?: number | null;
          platform_commission_pct?: number | null;
          quote?: Json | null;
          quote_pdf_url?: string | null;
          receipt_pdf_url?: string | null;
          requirements?: Json | null;
          scheduled_date?: string | null;
          scheduled_time?: string | null;
          service_type?: string | null;
          setup_completed?: boolean | null;
          status?: string;
          status_history?: Json | null;
          teardown_completed?: boolean | null;
          total_amount?: number | null;
          updated_at?: string | null;
          vendor_id: string;
          vendor_rating?: number | null;
          vendor_receives?: number | null;
        };
        Update: {
          actual_delivery_time?: string | null;
          cancelled_at?: string | null;
          completed_at?: string | null;
          confirmed_at?: string | null;
          contract_signed?: boolean | null;
          contract_signed_at?: string | null;
          contract_signed_by_organizer?: boolean | null;
          contract_signed_by_vendor?: boolean | null;
          contract_url?: string | null;
          created_at?: string | null;
          currency?: string | null;
          delivery_notes?: string | null;
          event_id?: string;
          extra?: Json | null;
          id?: string;
          invoice_pdf_url?: string | null;
          negotiation_messages?: Json | null;
          organizer_id?: string;
          organizer_rating?: number | null;
          platform_commission?: number | null;
          platform_commission_pct?: number | null;
          quote?: Json | null;
          quote_pdf_url?: string | null;
          receipt_pdf_url?: string | null;
          requirements?: Json | null;
          scheduled_date?: string | null;
          scheduled_time?: string | null;
          service_type?: string | null;
          setup_completed?: boolean | null;
          status?: string;
          status_history?: Json | null;
          teardown_completed?: boolean | null;
          total_amount?: number | null;
          updated_at?: string | null;
          vendor_id?: string;
          vendor_rating?: number | null;
          vendor_receives?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "bookings_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "bookings_organizer_id_fkey";
            columns: ["organizer_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "bookings_vendor_id_fkey";
            columns: ["vendor_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      budget_entries: {
        Row: {
          amount: number;
          category: string;
          created_at: string | null;
          entry_date: string;
          entry_type: string;
          extra: Json | null;
          id: string;
          note: string | null;
          org_id: string;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          category: string;
          created_at?: string | null;
          entry_date: string;
          entry_type: string;
          extra?: Json | null;
          id?: string;
          note?: string | null;
          org_id: string;
        };
        Update: {
          amount?: number;
          category?: string;
          created_at?: string | null;
          entry_date?: string;
          entry_type?: string;
          extra?: Json | null;
          id?: string;
          note?: string | null;
          org_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "budget_entries_org_id_fkey";
            columns: ["org_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      calendar_links: {
        Row: {
          connection_id: string;
          created_at: string;
          entity_id: string;
          entity_type: string;
          etag: string | null;
          google_calendar_id: string;
          google_event_id: string | null;
          id: string;
          last_error: string | null;
          last_synced_at: string | null;
          meet_url: string | null;
          request_id: string;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          connection_id: string;
          created_at?: string;
          entity_id: string;
          entity_type: string;
          etag?: string | null;
          google_calendar_id: string;
          google_event_id?: string | null;
          id?: string;
          last_error?: string | null;
          last_synced_at?: string | null;
          meet_url?: string | null;
          request_id: string;
          status?: string;
        };
        Update: {
          connection_id?: string;
          created_at?: string;
          entity_id?: string;
          entity_type?: string;
          etag?: string | null;
          google_calendar_id?: string;
          google_event_id?: string | null;
          id?: string;
          last_error?: string | null;
          last_synced_at?: string | null;
          meet_url?: string | null;
          request_id?: string;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "calendar_links_connection_id_fkey";
            columns: ["connection_id"];
            isOneToOne: false;
            referencedRelation: "integration_connections";
            referencedColumns: ["id"];
          },
        ];
      };
      category_field_sets: {
        Row: {
          extra: Json | null;
          fields: NonNullable<Json>;
          id: string;
          super_category_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          extra?: Json | null;
          fields?: NonNullable<Json>;
          id?: string;
          super_category_id?: string | null;
        };
        Update: {
          extra?: Json | null;
          fields?: NonNullable<Json>;
          id?: string;
          super_category_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "category_field_sets_super_category_id_fkey";
            columns: ["super_category_id"];
            isOneToOne: false;
            referencedRelation: "event_categories";
            referencedColumns: ["id"];
          },
        ];
      };
      category_requests: {
        Row: {
          admin_note: string | null;
          category_type: string;
          created_at: string | null;
          decided_at: string | null;
          extra: Json | null;
          id: string;
          name: string;
          requested_by: string | null;
          requested_by_name: string | null;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          admin_note?: string | null;
          category_type: string;
          created_at?: string | null;
          decided_at?: string | null;
          extra?: Json | null;
          id?: string;
          name: string;
          requested_by?: string | null;
          requested_by_name?: string | null;
          status?: string;
        };
        Update: {
          admin_note?: string | null;
          category_type?: string;
          created_at?: string | null;
          decided_at?: string | null;
          extra?: Json | null;
          id?: string;
          name?: string;
          requested_by?: string | null;
          requested_by_name?: string | null;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "category_requests_requested_by_fkey";
            columns: ["requested_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      certificate_jobs: {
        Row: {
          attempts: number;
          certificate_id: string;
          created_at: string;
          event_id: string;
          id: string;
          kind: string;
          last_error: string | null;
          not_before: string;
          status: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          attempts?: number;
          certificate_id: string;
          created_at?: string;
          event_id: string;
          id?: string;
          kind: string;
          last_error?: string | null;
          not_before?: string;
          status?: string;
          updated_at?: string;
        };
        Update: {
          attempts?: number;
          certificate_id?: string;
          created_at?: string;
          event_id?: string;
          id?: string;
          kind?: string;
          last_error?: string | null;
          not_before?: string;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "certificate_jobs_certificate_id_fkey";
            columns: ["certificate_id"];
            isOneToOne: false;
            referencedRelation: "certificates";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "certificate_jobs_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
        ];
      };
      certificate_template_versions: {
        Row: {
          assets: NonNullable<Json>;
          created_at: string;
          id: string;
          layout: NonNullable<Json>;
          template_id: string;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          assets?: NonNullable<Json>;
          created_at?: string;
          id?: string;
          layout: NonNullable<Json>;
          template_id: string;
          version: number;
        };
        Update: {
          assets?: NonNullable<Json>;
          created_at?: string;
          id?: string;
          layout?: NonNullable<Json>;
          template_id?: string;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "certificate_template_versions_template_id_fkey";
            columns: ["template_id"];
            isOneToOne: false;
            referencedRelation: "certificate_templates";
            referencedColumns: ["id"];
          },
        ];
      };
      certificate_templates: {
        Row: {
          assets: NonNullable<Json>;
          created_at: string | null;
          email_attach_pdf: boolean;
          event_id: string | null;
          extra: Json | null;
          id: string;
          is_test: boolean;
          layout: NonNullable<Json>;
          name: string;
          organizer_id: string;
          status: string;
          updated_at: string | null;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          assets?: NonNullable<Json>;
          created_at?: string | null;
          email_attach_pdf?: boolean;
          event_id?: string | null;
          extra?: Json | null;
          id?: string;
          is_test?: boolean;
          layout?: NonNullable<Json>;
          name?: string;
          organizer_id: string;
          status?: string;
          updated_at?: string | null;
          version?: number;
        };
        Update: {
          assets?: NonNullable<Json>;
          created_at?: string | null;
          email_attach_pdf?: boolean;
          event_id?: string | null;
          extra?: Json | null;
          id?: string;
          is_test?: boolean;
          layout?: NonNullable<Json>;
          name?: string;
          organizer_id?: string;
          status?: string;
          updated_at?: string | null;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "certificate_templates_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "certificate_templates_organizer_id_fkey";
            columns: ["organizer_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      certificate_verifications: {
        Row: {
          certificate_id: string | null;
          code: string;
          created_at: string;
          event_id: string | null;
          event_title: string;
          issued_at: string;
          issuer_name: string | null;
          organizer_id: string | null;
          payload_hash: string | null;
          recipient_name: string;
          render_payload: Json | null;
          revoked_at: string | null;
          role: string | null;
          short_code: string | null;
          signature: string | null;
          status: string;
          template_snapshot_hash: string | null;
        };
        ComputedFields: never;
        Insert: {
          certificate_id?: string | null;
          code: string;
          created_at?: string;
          event_id?: string | null;
          event_title?: string;
          issued_at?: string;
          issuer_name?: string | null;
          organizer_id?: string | null;
          payload_hash?: string | null;
          recipient_name?: string;
          render_payload?: Json | null;
          revoked_at?: string | null;
          role?: string | null;
          short_code?: string | null;
          signature?: string | null;
          status?: string;
          template_snapshot_hash?: string | null;
        };
        Update: {
          certificate_id?: string | null;
          code?: string;
          created_at?: string;
          event_id?: string | null;
          event_title?: string;
          issued_at?: string;
          issuer_name?: string | null;
          organizer_id?: string | null;
          payload_hash?: string | null;
          recipient_name?: string;
          render_payload?: Json | null;
          revoked_at?: string | null;
          role?: string | null;
          short_code?: string | null;
          signature?: string | null;
          status?: string;
          template_snapshot_hash?: string | null;
        };
        Relationships: [];
      };
      certificates: {
        Row: {
          certificate_number: string;
          created_at: string | null;
          data: NonNullable<Json>;
          download_count: number | null;
          event_id: string;
          extra: Json | null;
          id: string;
          is_test: boolean;
          issued_at: string | null;
          organizer_id: string;
          registration_id: string | null;
          status: string | null;
          template_id: string | null;
          template_version: number;
          updated_at: string | null;
          user_id: string | null;
          verification_code: string;
          verification_count: number | null;
        };
        ComputedFields: never;
        Insert: {
          certificate_number: string;
          created_at?: string | null;
          data?: NonNullable<Json>;
          download_count?: number | null;
          event_id: string;
          extra?: Json | null;
          id?: string;
          is_test?: boolean;
          issued_at?: string | null;
          organizer_id: string;
          registration_id?: string | null;
          status?: string | null;
          template_id?: string | null;
          template_version?: number;
          updated_at?: string | null;
          user_id?: string | null;
          verification_code: string;
          verification_count?: number | null;
        };
        Update: {
          certificate_number?: string;
          created_at?: string | null;
          data?: NonNullable<Json>;
          download_count?: number | null;
          event_id?: string;
          extra?: Json | null;
          id?: string;
          is_test?: boolean;
          issued_at?: string | null;
          organizer_id?: string;
          registration_id?: string | null;
          status?: string | null;
          template_id?: string | null;
          template_version?: number;
          updated_at?: string | null;
          user_id?: string | null;
          verification_code?: string;
          verification_count?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "certificates_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "certificates_organizer_id_fkey";
            columns: ["organizer_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "certificates_registration_id_fkey";
            columns: ["registration_id"];
            isOneToOne: false;
            referencedRelation: "registrations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "certificates_template_id_fkey";
            columns: ["template_id"];
            isOneToOne: false;
            referencedRelation: "certificate_templates";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "certificates_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      checklist_templates: {
        Row: {
          created_at: string | null;
          event_format_id: string | null;
          extra: Json | null;
          id: string;
          items: NonNullable<Json>;
          super_category_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string | null;
          event_format_id?: string | null;
          extra?: Json | null;
          id?: string;
          items?: NonNullable<Json>;
          super_category_id?: string | null;
        };
        Update: {
          created_at?: string | null;
          event_format_id?: string | null;
          extra?: Json | null;
          id?: string;
          items?: NonNullable<Json>;
          super_category_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "checklist_templates_event_format_id_fkey";
            columns: ["event_format_id"];
            isOneToOne: false;
            referencedRelation: "event_categories";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "checklist_templates_super_category_id_fkey";
            columns: ["super_category_id"];
            isOneToOne: false;
            referencedRelation: "event_categories";
            referencedColumns: ["id"];
          },
        ];
      };
      client_request_ids: {
        Row: {
          actor_user_id: string | null;
          created_at: string;
          id: string;
          key: string;
          response: Json | null;
          scope: string;
        };
        ComputedFields: never;
        Insert: {
          actor_user_id?: string | null;
          created_at?: string;
          id?: string;
          key: string;
          response?: Json | null;
          scope: string;
        };
        Update: {
          actor_user_id?: string | null;
          created_at?: string;
          id?: string;
          key?: string;
          response?: Json | null;
          scope?: string;
        };
        Relationships: [
          {
            foreignKeyName: "client_request_ids_actor_user_id_fkey";
            columns: ["actor_user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      club_roster: {
        Row: {
          created_at: string;
          designation: string | null;
          email: string | null;
          full_name: string;
          id: string;
          is_lead: boolean;
          member_code: string | null;
          phone: string | null;
          team_id: string;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          designation?: string | null;
          email?: string | null;
          full_name: string;
          id?: string;
          is_lead?: boolean;
          member_code?: string | null;
          phone?: string | null;
          team_id: string;
          user_id?: string | null;
        };
        Update: {
          created_at?: string;
          designation?: string | null;
          email?: string | null;
          full_name?: string;
          id?: string;
          is_lead?: boolean;
          member_code?: string | null;
          phone?: string | null;
          team_id?: string;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "club_roster_team_id_fkey";
            columns: ["team_id"];
            isOneToOne: false;
            referencedRelation: "teams";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "club_roster_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      compete_access_failures: {
        Row: {
          created_at: string;
          event_id: string;
          id: string;
          ip_hash: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          event_id: string;
          id?: string;
          ip_hash?: string | null;
        };
        Update: {
          created_at?: string;
          event_id?: string;
          id?: string;
          ip_hash?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "compete_access_failures_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
        ];
      };
      connection_audit: {
        Row: {
          action: string;
          actor_id: string | null;
          connection_id: string | null;
          created_at: string;
          details: NonNullable<Json>;
          id: string;
          owner_id: string;
          owner_type: string;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_id?: string | null;
          connection_id?: string | null;
          created_at?: string;
          details?: NonNullable<Json>;
          id?: string;
          owner_id: string;
          owner_type: string;
        };
        Update: {
          action?: string;
          actor_id?: string | null;
          connection_id?: string | null;
          created_at?: string;
          details?: NonNullable<Json>;
          id?: string;
          owner_id?: string;
          owner_type?: string;
        };
        Relationships: [
          {
            foreignKeyName: "connection_audit_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "connection_audit_connection_id_fkey";
            columns: ["connection_id"];
            isOneToOne: false;
            referencedRelation: "integration_connections";
            referencedColumns: ["id"];
          },
        ];
      };
      connection_grants: {
        Row: {
          capabilities: string[];
          connection_id: string;
          created_at: string;
          granted_by: string | null;
          id: string;
          revoked_at: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          capabilities?: string[];
          connection_id: string;
          created_at?: string;
          granted_by?: string | null;
          id?: string;
          revoked_at?: string | null;
          user_id: string;
        };
        Update: {
          capabilities?: string[];
          connection_id?: string;
          created_at?: string;
          granted_by?: string | null;
          id?: string;
          revoked_at?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "connection_grants_connection_id_fkey";
            columns: ["connection_id"];
            isOneToOne: false;
            referencedRelation: "integration_connections";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "connection_grants_granted_by_fkey";
            columns: ["granted_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "connection_grants_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      connection_reconnect_tokens: {
        Row: {
          connection_id: string | null;
          created_at: string;
          created_by: string | null;
          expires_at: string;
          id: string;
          owner_id: string;
          owner_type: string;
          token_hash: string;
          used_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          connection_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          expires_at: string;
          id?: string;
          owner_id: string;
          owner_type: string;
          token_hash: string;
          used_at?: string | null;
        };
        Update: {
          connection_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          expires_at?: string;
          id?: string;
          owner_id?: string;
          owner_type?: string;
          token_hash?: string;
          used_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "connection_reconnect_tokens_connection_id_fkey";
            columns: ["connection_id"];
            isOneToOne: false;
            referencedRelation: "integration_connections";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "connection_reconnect_tokens_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      connection_usage: {
        Row: {
          capability: string;
          connection_id: string;
          count: number;
          usage_date: string;
        };
        ComputedFields: never;
        Insert: {
          capability: string;
          connection_id: string;
          count?: number;
          usage_date: string;
        };
        Update: {
          capability?: string;
          connection_id?: string;
          count?: number;
          usage_date?: string;
        };
        Relationships: [
          {
            foreignKeyName: "connection_usage_connection_id_fkey";
            columns: ["connection_id"];
            isOneToOne: false;
            referencedRelation: "integration_connections";
            referencedColumns: ["id"];
          },
        ];
      };
      contact_messages: {
        Row: {
          assigned_to: string | null;
          created_at: string;
          email: string;
          expedited: boolean;
          id: string;
          ip_hash: string | null;
          message: string;
          name: string;
          notes: string | null;
          organization: string | null;
          spam_score: number | null;
          status: string;
          topic: string;
        };
        ComputedFields: never;
        Insert: {
          assigned_to?: string | null;
          created_at?: string;
          email: string;
          expedited?: boolean;
          id?: string;
          ip_hash?: string | null;
          message: string;
          name: string;
          notes?: string | null;
          organization?: string | null;
          spam_score?: number | null;
          status?: string;
          topic?: string;
        };
        Update: {
          assigned_to?: string | null;
          created_at?: string;
          email?: string;
          expedited?: boolean;
          id?: string;
          ip_hash?: string | null;
          message?: string;
          name?: string;
          notes?: string | null;
          organization?: string | null;
          spam_score?: number | null;
          status?: string;
          topic?: string;
        };
        Relationships: [
          {
            foreignKeyName: "contact_messages_assigned_to_fkey";
            columns: ["assigned_to"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      custom_form_responses: {
        Row: {
          answers: NonNullable<Json>;
          form_id: string;
          id: string;
          meta: NonNullable<Json>;
          respondent_email: string | null;
          respondent_name: string | null;
          submitted_at: string;
        };
        ComputedFields: never;
        Insert: {
          answers?: NonNullable<Json>;
          form_id: string;
          id?: string;
          meta?: NonNullable<Json>;
          respondent_email?: string | null;
          respondent_name?: string | null;
          submitted_at?: string;
        };
        Update: {
          answers?: NonNullable<Json>;
          form_id?: string;
          id?: string;
          meta?: NonNullable<Json>;
          respondent_email?: string | null;
          respondent_name?: string | null;
          submitted_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "custom_form_responses_form_id_fkey";
            columns: ["form_id"];
            isOneToOne: false;
            referencedRelation: "custom_forms";
            referencedColumns: ["id"];
          },
        ];
      };
      custom_forms: {
        Row: {
          created_at: string;
          description: string;
          fields: NonNullable<Json>;
          id: string;
          kind: string;
          owner_user_id: string;
          public_token: string;
          status: string;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          description?: string;
          fields?: NonNullable<Json>;
          id?: string;
          kind?: string;
          owner_user_id: string;
          public_token: string;
          status?: string;
          title: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          description?: string;
          fields?: NonNullable<Json>;
          id?: string;
          kind?: string;
          owner_user_id?: string;
          public_token?: string;
          status?: string;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "custom_forms_owner_user_id_fkey";
            columns: ["owner_user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      custom_pricing_agreements: {
        Row: {
          active: boolean | null;
          created_at: string | null;
          discount_pct: number | null;
          flat_monthly_override: number | null;
          id: string;
          notes: string | null;
          organizer_id: string;
          set_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean | null;
          created_at?: string | null;
          discount_pct?: number | null;
          flat_monthly_override?: number | null;
          id?: string;
          notes?: string | null;
          organizer_id: string;
          set_by?: string | null;
        };
        Update: {
          active?: boolean | null;
          created_at?: string | null;
          discount_pct?: number | null;
          flat_monthly_override?: number | null;
          id?: string;
          notes?: string | null;
          organizer_id?: string;
          set_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "custom_pricing_agreements_organizer_id_fkey";
            columns: ["organizer_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "custom_pricing_agreements_set_by_fkey";
            columns: ["set_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      drive_backups: {
        Row: {
          created_at: string;
          event_id: string;
          files_done: number;
          files_failed: number;
          files_total: number;
          finished_at: string | null;
          id: string;
          last_error: string | null;
          media_paths: string[];
          organizer_id: string;
          requested_by: string | null;
          status: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          event_id: string;
          files_done?: number;
          files_failed?: number;
          files_total?: number;
          finished_at?: string | null;
          id?: string;
          last_error?: string | null;
          media_paths?: string[];
          organizer_id: string;
          requested_by?: string | null;
          status?: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          event_id?: string;
          files_done?: number;
          files_failed?: number;
          files_total?: number;
          finished_at?: string | null;
          id?: string;
          last_error?: string | null;
          media_paths?: string[];
          organizer_id?: string;
          requested_by?: string | null;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "drive_backups_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "drive_backups_organizer_id_fkey";
            columns: ["organizer_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "drive_backups_requested_by_fkey";
            columns: ["requested_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      email_limit_overrides: {
        Row: {
          created_at: string;
          daily_cap: number | null;
          expires_at: string | null;
          max_per_send: number | null;
          monthly_cap: number | null;
          owner_id: string;
          reason: string;
          set_by: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          daily_cap?: number | null;
          expires_at?: string | null;
          max_per_send?: number | null;
          monthly_cap?: number | null;
          owner_id: string;
          reason: string;
          set_by?: string | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          daily_cap?: number | null;
          expires_at?: string | null;
          max_per_send?: number | null;
          monthly_cap?: number | null;
          owner_id?: string;
          reason?: string;
          set_by?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "email_limit_overrides_owner_id_fkey";
            columns: ["owner_id"];
            isOneToOne: true;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "email_limit_overrides_set_by_fkey";
            columns: ["set_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      email_log: {
        Row: {
          batch_key: string | null;
          connection_id: string | null;
          created_at: string;
          error: string | null;
          id: string;
          idempotency_key: string | null;
          kind: string;
          lane: string;
          payload: NonNullable<Json>;
          provider_id: string | null;
          recipient: string;
          sent_at: string | null;
          status: string;
          subject: string;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          batch_key?: string | null;
          connection_id?: string | null;
          created_at?: string;
          error?: string | null;
          id?: string;
          idempotency_key?: string | null;
          kind: string;
          lane?: string;
          payload?: NonNullable<Json>;
          provider_id?: string | null;
          recipient: string;
          sent_at?: string | null;
          status?: string;
          subject?: string;
          user_id?: string | null;
        };
        Update: {
          batch_key?: string | null;
          connection_id?: string | null;
          created_at?: string;
          error?: string | null;
          id?: string;
          idempotency_key?: string | null;
          kind?: string;
          lane?: string;
          payload?: NonNullable<Json>;
          provider_id?: string | null;
          recipient?: string;
          sent_at?: string | null;
          status?: string;
          subject?: string;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "email_log_connection_id_fkey";
            columns: ["connection_id"];
            isOneToOne: false;
            referencedRelation: "integration_connections";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "email_log_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      email_outbox: {
        Row: {
          attempt_at: string | null;
          attempt_count: number;
          batch_id: string | null;
          connection_id: string | null;
          created_at: string;
          id: string;
          idempotency_key: string | null;
          last_error: string | null;
          not_before: string | null;
          paused: boolean;
          payload: NonNullable<Json>;
          priority: number;
          skip_reason: string | null;
          status: string;
          time_sensitive: boolean;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          attempt_at?: string | null;
          attempt_count?: number;
          batch_id?: string | null;
          connection_id?: string | null;
          created_at?: string;
          id?: string;
          idempotency_key?: string | null;
          last_error?: string | null;
          not_before?: string | null;
          paused?: boolean;
          payload?: NonNullable<Json>;
          priority?: number;
          skip_reason?: string | null;
          status?: string;
          time_sensitive?: boolean;
          updated_at?: string;
        };
        Update: {
          attempt_at?: string | null;
          attempt_count?: number;
          batch_id?: string | null;
          connection_id?: string | null;
          created_at?: string;
          id?: string;
          idempotency_key?: string | null;
          last_error?: string | null;
          not_before?: string | null;
          paused?: boolean;
          payload?: NonNullable<Json>;
          priority?: number;
          skip_reason?: string | null;
          status?: string;
          time_sensitive?: boolean;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "email_outbox_batch_id_fkey";
            columns: ["batch_id"];
            isOneToOne: false;
            referencedRelation: "email_send_batches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "email_outbox_connection_id_fkey";
            columns: ["connection_id"];
            isOneToOne: false;
            referencedRelation: "integration_connections";
            referencedColumns: ["id"];
          },
        ];
      };
      email_send_batches: {
        Row: {
          cancelled: number;
          connection_id: string;
          created_at: string;
          created_by: string | null;
          event_id: string | null;
          failed: number;
          id: string;
          kind: string;
          not_before: string | null;
          owner_id: string;
          owner_type: string;
          sent: number;
          skipped: number;
          spread_days: number | null;
          status: string;
          subject: string | null;
          total: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          cancelled?: number;
          connection_id: string;
          created_at?: string;
          created_by?: string | null;
          event_id?: string | null;
          failed?: number;
          id?: string;
          kind: string;
          not_before?: string | null;
          owner_id: string;
          owner_type: string;
          sent?: number;
          skipped?: number;
          spread_days?: number | null;
          status?: string;
          subject?: string | null;
          total?: number;
          updated_at?: string;
        };
        Update: {
          cancelled?: number;
          connection_id?: string;
          created_at?: string;
          created_by?: string | null;
          event_id?: string | null;
          failed?: number;
          id?: string;
          kind?: string;
          not_before?: string | null;
          owner_id?: string;
          owner_type?: string;
          sent?: number;
          skipped?: number;
          spread_days?: number | null;
          status?: string;
          subject?: string | null;
          total?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "email_send_batches_connection_id_fkey";
            columns: ["connection_id"];
            isOneToOne: false;
            referencedRelation: "integration_connections";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "email_send_batches_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "email_send_batches_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
        ];
      };
      email_suppressions: {
        Row: {
          created_at: string;
          email_normalized: string;
          id: string;
          owner_id: string;
          reason: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          email_normalized: string;
          id?: string;
          owner_id: string;
          reason?: string | null;
        };
        Update: {
          created_at?: string;
          email_normalized?: string;
          id?: string;
          owner_id?: string;
          reason?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "email_suppressions_owner_id_fkey";
            columns: ["owner_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      event_access_tiers: {
        Row: {
          description: string | null;
          event_id: string;
          extra: Json | null;
          id: string;
          name: string;
          sort_order: number | null;
        };
        ComputedFields: never;
        Insert: {
          description?: string | null;
          event_id: string;
          extra?: Json | null;
          id?: string;
          name: string;
          sort_order?: number | null;
        };
        Update: {
          description?: string | null;
          event_id?: string;
          extra?: Json | null;
          id?: string;
          name?: string;
          sort_order?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "event_access_tiers_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
        ];
      };
      event_agenda_items: {
        Row: {
          add_to_calendar: boolean;
          description: string | null;
          duration: string | null;
          end_clock: string | null;
          end_time: string | null;
          event_id: string;
          extra: Json | null;
          id: string;
          item_type: string | null;
          linked_child_event_id: string | null;
          location: string | null;
          room: string | null;
          session_date: string | null;
          speaker_names: string[] | null;
          start_clock: string | null;
          start_time: string | null;
          status: string | null;
          timezone: string | null;
          title: string;
          track_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          add_to_calendar?: boolean;
          description?: string | null;
          duration?: string | null;
          end_clock?: string | null;
          end_time?: string | null;
          event_id: string;
          extra?: Json | null;
          id?: string;
          item_type?: string | null;
          linked_child_event_id?: string | null;
          location?: string | null;
          room?: string | null;
          session_date?: string | null;
          speaker_names?: string[] | null;
          start_clock?: string | null;
          start_time?: string | null;
          status?: string | null;
          timezone?: string | null;
          title: string;
          track_id?: string | null;
        };
        Update: {
          add_to_calendar?: boolean;
          description?: string | null;
          duration?: string | null;
          end_clock?: string | null;
          end_time?: string | null;
          event_id?: string;
          extra?: Json | null;
          id?: string;
          item_type?: string | null;
          linked_child_event_id?: string | null;
          location?: string | null;
          room?: string | null;
          session_date?: string | null;
          speaker_names?: string[] | null;
          start_clock?: string | null;
          start_time?: string | null;
          status?: string | null;
          timezone?: string | null;
          title?: string;
          track_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "event_agenda_items_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "event_agenda_items_linked_child_event_id_fkey";
            columns: ["linked_child_event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "event_agenda_items_track_id_fkey";
            columns: ["track_id"];
            isOneToOne: false;
            referencedRelation: "hackathon_tracks";
            referencedColumns: ["id"];
          },
        ];
      };
      event_agenda_speakers: {
        Row: {
          agenda_item_id: string;
          speaker_id: string;
        };
        ComputedFields: never;
        Insert: {
          agenda_item_id: string;
          speaker_id: string;
        };
        Update: {
          agenda_item_id?: string;
          speaker_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "event_agenda_speakers_agenda_item_id_fkey";
            columns: ["agenda_item_id"];
            isOneToOne: false;
            referencedRelation: "event_agenda_items";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "event_agenda_speakers_speaker_id_fkey";
            columns: ["speaker_id"];
            isOneToOne: false;
            referencedRelation: "event_speakers";
            referencedColumns: ["id"];
          },
        ];
      };
      event_categories: {
        Row: {
          active: boolean | null;
          admin_note: string | null;
          category_type: string;
          checklist: Json | null;
          created_at: string | null;
          description: string | null;
          extra: Json | null;
          id: string;
          name: string;
          recommended_modules: string[];
          updated_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean | null;
          admin_note?: string | null;
          category_type: string;
          checklist?: Json | null;
          created_at?: string | null;
          description?: string | null;
          extra?: Json | null;
          id?: string;
          name: string;
          recommended_modules?: string[];
          updated_at?: string | null;
        };
        Update: {
          active?: boolean | null;
          admin_note?: string | null;
          category_type?: string;
          checklist?: Json | null;
          created_at?: string | null;
          description?: string | null;
          extra?: Json | null;
          id?: string;
          name?: string;
          recommended_modules?: string[];
          updated_at?: string | null;
        };
        Relationships: [];
      };
      event_checklist_items: {
        Row: {
          done: boolean | null;
          event_id: string;
          extra: Json | null;
          id: string;
          label: string;
          sort_order: number | null;
        };
        ComputedFields: never;
        Insert: {
          done?: boolean | null;
          event_id: string;
          extra?: Json | null;
          id?: string;
          label: string;
          sort_order?: number | null;
        };
        Update: {
          done?: boolean | null;
          event_id?: string;
          extra?: Json | null;
          id?: string;
          label?: string;
          sort_order?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "event_checklist_items_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
        ];
      };
      event_email_templates: {
        Row: {
          body: string;
          created_at: string;
          event_id: string;
          extra: NonNullable<Json>;
          id: string;
          include_blocks: string[];
          kind: string;
          subject: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          body?: string;
          created_at?: string;
          event_id: string;
          extra?: NonNullable<Json>;
          id?: string;
          include_blocks?: string[];
          kind: string;
          subject?: string;
          updated_at?: string;
        };
        Update: {
          body?: string;
          created_at?: string;
          event_id?: string;
          extra?: NonNullable<Json>;
          id?: string;
          include_blocks?: string[];
          kind?: string;
          subject?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "event_email_templates_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
        ];
      };
      event_expenses: {
        Row: {
          amount: number;
          booking_id: string | null;
          category: string;
          created_at: string;
          created_by: string | null;
          description: string;
          event_id: string;
          external_vendor_id: string | null;
          id: string;
          kind: string;
          paid_on: string | null;
          receipt_path: string | null;
          status: string;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          booking_id?: string | null;
          category?: string;
          created_at?: string;
          created_by?: string | null;
          description?: string;
          event_id: string;
          external_vendor_id?: string | null;
          id?: string;
          kind?: string;
          paid_on?: string | null;
          receipt_path?: string | null;
          status?: string;
          title: string;
          updated_at?: string;
        };
        Update: {
          amount?: number;
          booking_id?: string | null;
          category?: string;
          created_at?: string;
          created_by?: string | null;
          description?: string;
          event_id?: string;
          external_vendor_id?: string | null;
          id?: string;
          kind?: string;
          paid_on?: string | null;
          receipt_path?: string | null;
          status?: string;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "event_expenses_booking_id_fkey";
            columns: ["booking_id"];
            isOneToOne: false;
            referencedRelation: "bookings";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "event_expenses_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "event_expenses_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "event_expenses_external_vendor_id_fkey";
            columns: ["external_vendor_id"];
            isOneToOne: false;
            referencedRelation: "event_external_vendors";
            referencedColumns: ["id"];
          },
        ];
      };
      event_external_vendors: {
        Row: {
          budget: number | null;
          contact: string;
          created_at: string;
          created_by: string | null;
          description: string;
          event_id: string;
          id: string;
          name: string;
          status: string;
          updated_at: string;
          vendor_type: string;
        };
        ComputedFields: never;
        Insert: {
          budget?: number | null;
          contact?: string;
          created_at?: string;
          created_by?: string | null;
          description?: string;
          event_id: string;
          id?: string;
          name: string;
          status?: string;
          updated_at?: string;
          vendor_type?: string;
        };
        Update: {
          budget?: number | null;
          contact?: string;
          created_at?: string;
          created_by?: string | null;
          description?: string;
          event_id?: string;
          id?: string;
          name?: string;
          status?: string;
          updated_at?: string;
          vendor_type?: string;
        };
        Relationships: [
          {
            foreignKeyName: "event_external_vendors_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "event_external_vendors_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
        ];
      };
      event_form_fields: {
        Row: {
          archived_at: string | null;
          created_at: string;
          event_id: string;
          help_text: string | null;
          id: string;
          is_system: boolean;
          key: string;
          label: string;
          options: NonNullable<Json>;
          order_index: number;
          placeholder: string | null;
          required: boolean;
          scope: string;
          type: string;
          updated_at: string;
          validation: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          created_at?: string;
          event_id: string;
          help_text?: string | null;
          id?: string;
          is_system?: boolean;
          key: string;
          label: string;
          options?: NonNullable<Json>;
          order_index?: number;
          placeholder?: string | null;
          required?: boolean;
          scope?: string;
          type: string;
          updated_at?: string;
          validation?: NonNullable<Json>;
        };
        Update: {
          archived_at?: string | null;
          created_at?: string;
          event_id?: string;
          help_text?: string | null;
          id?: string;
          is_system?: boolean;
          key?: string;
          label?: string;
          options?: NonNullable<Json>;
          order_index?: number;
          placeholder?: string | null;
          required?: boolean;
          scope?: string;
          type?: string;
          updated_at?: string;
          validation?: NonNullable<Json>;
        };
        Relationships: [
          {
            foreignKeyName: "event_form_fields_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
        ];
      };
      event_invites: {
        Row: {
          created_at: string | null;
          email: string;
          event_id: string;
          expires_at: string | null;
          extra: Json | null;
          id: string;
          is_test: boolean;
          kind: string | null;
          name: string | null;
          opened_at: string | null;
          registered_at: string | null;
          registration_id: string | null;
          single_use: boolean | null;
          tier: string | null;
          token: string | null;
          updated_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string | null;
          email: string;
          event_id: string;
          expires_at?: string | null;
          extra?: Json | null;
          id?: string;
          is_test?: boolean;
          kind?: string | null;
          name?: string | null;
          opened_at?: string | null;
          registered_at?: string | null;
          registration_id?: string | null;
          single_use?: boolean | null;
          tier?: string | null;
          token?: string | null;
          updated_at?: string | null;
        };
        Update: {
          created_at?: string | null;
          email?: string;
          event_id?: string;
          expires_at?: string | null;
          extra?: Json | null;
          id?: string;
          is_test?: boolean;
          kind?: string | null;
          name?: string | null;
          opened_at?: string | null;
          registered_at?: string | null;
          registration_id?: string | null;
          single_use?: boolean | null;
          tier?: string | null;
          token?: string | null;
          updated_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "event_invites_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "event_invites_registration_fk";
            columns: ["registration_id"];
            isOneToOne: false;
            referencedRelation: "registrations";
            referencedColumns: ["id"];
          },
        ];
      };
      event_modules: {
        Row: {
          enabled: boolean;
          event_id: string;
          module_key: string;
          settings: NonNullable<Json>;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          enabled?: boolean;
          event_id: string;
          module_key: string;
          settings?: NonNullable<Json>;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          enabled?: boolean;
          event_id?: string;
          module_key?: string;
          settings?: NonNullable<Json>;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "event_modules_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "event_modules_module_key_fkey";
            columns: ["module_key"];
            isOneToOne: false;
            referencedRelation: "modules";
            referencedColumns: ["key"];
          },
          {
            foreignKeyName: "event_modules_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      event_reports: {
        Row: {
          admin_note: string | null;
          created_at: string | null;
          decided_at: string | null;
          decided_by: string | null;
          event_id: string;
          event_title: string | null;
          extra: Json | null;
          id: string;
          reason: string;
          reporter_email: string | null;
          status: string | null;
        };
        ComputedFields: never;
        Insert: {
          admin_note?: string | null;
          created_at?: string | null;
          decided_at?: string | null;
          decided_by?: string | null;
          event_id: string;
          event_title?: string | null;
          extra?: Json | null;
          id?: string;
          reason: string;
          reporter_email?: string | null;
          status?: string | null;
        };
        Update: {
          admin_note?: string | null;
          created_at?: string | null;
          decided_at?: string | null;
          decided_by?: string | null;
          event_id?: string;
          event_title?: string | null;
          extra?: Json | null;
          id?: string;
          reason?: string;
          reporter_email?: string | null;
          status?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "event_reports_decided_by_fkey";
            columns: ["decided_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "event_reports_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
        ];
      };
      event_speakers: {
        Row: {
          bio: string | null;
          company: string | null;
          created_at: string | null;
          designation: string | null;
          email: string | null;
          end_time: string | null;
          event_id: string;
          extra: Json | null;
          id: string;
          is_contact_public: boolean | null;
          linkedin: string | null;
          name: string;
          phone: string | null;
          profile_image: string | null;
          purpose: string | null;
          session_title: string | null;
          start_time: string | null;
          twitter: string | null;
          visibility_tier: string | null;
          website: string | null;
        };
        ComputedFields: never;
        Insert: {
          bio?: string | null;
          company?: string | null;
          created_at?: string | null;
          designation?: string | null;
          email?: string | null;
          end_time?: string | null;
          event_id: string;
          extra?: Json | null;
          id?: string;
          is_contact_public?: boolean | null;
          linkedin?: string | null;
          name: string;
          phone?: string | null;
          profile_image?: string | null;
          purpose?: string | null;
          session_title?: string | null;
          start_time?: string | null;
          twitter?: string | null;
          visibility_tier?: string | null;
          website?: string | null;
        };
        Update: {
          bio?: string | null;
          company?: string | null;
          created_at?: string | null;
          designation?: string | null;
          email?: string | null;
          end_time?: string | null;
          event_id?: string;
          extra?: Json | null;
          id?: string;
          is_contact_public?: boolean | null;
          linkedin?: string | null;
          name?: string;
          phone?: string | null;
          profile_image?: string | null;
          purpose?: string | null;
          session_title?: string | null;
          start_time?: string | null;
          twitter?: string | null;
          visibility_tier?: string | null;
          website?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "event_speakers_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
        ];
      };
      event_sponsors_partners: {
        Row: {
          accepted_at: string | null;
          amount_received: number;
          benefits: Json | null;
          collaboration_terms: string | null;
          contact_email: string | null;
          contact_name: string | null;
          contact_phone: string | null;
          contract_value: number | null;
          contribution_custom: string | null;
          contribution_kind: string | null;
          created_at: string | null;
          event_id: string;
          extra: Json | null;
          id: string;
          invite_token: string | null;
          invited_at: string | null;
          invited_email: string | null;
          logo_url: string | null;
          name: string;
          partnership_kind: string | null;
          payment_status: string;
          received_on: string | null;
          role: string | null;
          tier: string | null;
          track_id: string | null;
          type: string;
          updated_at: string | null;
          user_id: string | null;
          website_url: string | null;
        };
        ComputedFields: never;
        Insert: {
          accepted_at?: string | null;
          amount_received?: number;
          benefits?: Json | null;
          collaboration_terms?: string | null;
          contact_email?: string | null;
          contact_name?: string | null;
          contact_phone?: string | null;
          contract_value?: number | null;
          contribution_custom?: string | null;
          contribution_kind?: string | null;
          created_at?: string | null;
          event_id: string;
          extra?: Json | null;
          id?: string;
          invite_token?: string | null;
          invited_at?: string | null;
          invited_email?: string | null;
          logo_url?: string | null;
          name: string;
          partnership_kind?: string | null;
          payment_status?: string;
          received_on?: string | null;
          role?: string | null;
          tier?: string | null;
          track_id?: string | null;
          type: string;
          updated_at?: string | null;
          user_id?: string | null;
          website_url?: string | null;
        };
        Update: {
          accepted_at?: string | null;
          amount_received?: number;
          benefits?: Json | null;
          collaboration_terms?: string | null;
          contact_email?: string | null;
          contact_name?: string | null;
          contact_phone?: string | null;
          contract_value?: number | null;
          contribution_custom?: string | null;
          contribution_kind?: string | null;
          created_at?: string | null;
          event_id?: string;
          extra?: Json | null;
          id?: string;
          invite_token?: string | null;
          invited_at?: string | null;
          invited_email?: string | null;
          logo_url?: string | null;
          name?: string;
          partnership_kind?: string | null;
          payment_status?: string;
          received_on?: string | null;
          role?: string | null;
          tier?: string | null;
          track_id?: string | null;
          type?: string;
          updated_at?: string | null;
          user_id?: string | null;
          website_url?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "event_sponsors_partners_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "event_sponsors_partners_track_id_fkey";
            columns: ["track_id"];
            isOneToOne: false;
            referencedRelation: "hackathon_tracks";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "event_sponsors_partners_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      event_staff_assignment_members: {
        Row: {
          assignment_id: string;
          created_at: string;
          event_id: string;
          team_id: string;
          team_member_id: string;
        };
        ComputedFields: never;
        Insert: {
          assignment_id: string;
          created_at?: string;
          event_id: string;
          team_id: string;
          team_member_id: string;
        };
        Update: {
          assignment_id?: string;
          created_at?: string;
          event_id?: string;
          team_id?: string;
          team_member_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "event_staff_assignment_members_assignment_id_fkey";
            columns: ["assignment_id"];
            isOneToOne: false;
            referencedRelation: "event_staff_assignments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "event_staff_assignment_members_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "event_staff_assignment_members_team_id_fkey";
            columns: ["team_id"];
            isOneToOne: false;
            referencedRelation: "teams";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "event_staff_assignment_members_team_member_id_fkey";
            columns: ["team_member_id"];
            isOneToOne: false;
            referencedRelation: "team_members";
            referencedColumns: ["id"];
          },
        ];
      };
      event_staff_assignments: {
        Row: {
          event_id: string;
          id: string;
          lead_member_id: string | null;
          member_ids: string[];
          team_id: string;
        };
        ComputedFields: never;
        Insert: {
          event_id: string;
          id?: string;
          lead_member_id?: string | null;
          member_ids?: string[];
          team_id: string;
        };
        Update: {
          event_id?: string;
          id?: string;
          lead_member_id?: string | null;
          member_ids?: string[];
          team_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "event_staff_assignments_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "event_staff_assignments_lead_member_id_fkey";
            columns: ["lead_member_id"];
            isOneToOne: false;
            referencedRelation: "team_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "event_staff_assignments_team_id_fkey";
            columns: ["team_id"];
            isOneToOne: false;
            referencedRelation: "teams";
            referencedColumns: ["id"];
          },
        ];
      };
      event_passes: {
        Row: {
          created_at: string;
          ends_at: string | null;
          event_id: string;
          id: string;
          organizer_id: string;
          payment_id: string | null;
          price_paid_pkr: number | null;
          source: string;
          starts_at: string | null;
          status: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          ends_at?: string | null;
          event_id: string;
          id?: string;
          organizer_id: string;
          payment_id?: string | null;
          price_paid_pkr?: number | null;
          source?: string;
          starts_at?: string | null;
          status?: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          ends_at?: string | null;
          event_id?: string;
          id?: string;
          organizer_id?: string;
          payment_id?: string | null;
          price_paid_pkr?: number | null;
          source?: string;
          starts_at?: string | null;
          status?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      event_topups: {
        Row: {
          amount: number;
          created_at: string;
          ends_at: string | null;
          event_id: string | null;
          id: string;
          kind: string;
          organizer_id: string;
          payment_id: string | null;
          period: string;
          price_paid_pkr: number | null;
          starts_at: string | null;
          status: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          created_at?: string;
          ends_at?: string | null;
          event_id?: string | null;
          id?: string;
          kind: string;
          organizer_id: string;
          payment_id?: string | null;
          period: string;
          price_paid_pkr?: number | null;
          starts_at?: string | null;
          status?: string;
          updated_at?: string;
        };
        Update: {
          amount?: number;
          created_at?: string;
          ends_at?: string | null;
          event_id?: string | null;
          id?: string;
          kind?: string;
          organizer_id?: string;
          payment_id?: string | null;
          period?: string;
          price_paid_pkr?: number | null;
          starts_at?: string | null;
          status?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      events: {
        Row: {
          access_code: string | null;
          access_code_enc: string | null;
          access_code_hash: string | null;
          address: string | null;
          allow_group_registration: boolean;
          archived_at: string | null;
          available_seats: number | null;
          banner_image: string | null;
          budget_total: number | null;
          category: string | null;
          certificate_template_id: string | null;
          certificate_type: string | null;
          check_ins_count: number | null;
          city: string | null;
          completion_rate: number | null;
          country: string | null;
          created_at: string | null;
          currency: string | null;
          custom_field_values: Json | null;
          custom_form: Json | null;
          deleted_at: string | null;
          description: string | null;
          end_date: string | null;
          end_time: string | null;
          event_format_id: string | null;
          event_type: string | null;
          extra: Json | null;
          format: string | null;
          gallery_images: string[] | null;
          group_max_size: number | null;
          group_min_size: number | null;
          hackathon_enabled: boolean;
          id: string;
          is_demo: boolean;
          is_free: boolean | null;
          is_recurring: boolean | null;
          is_test: boolean;
          issue_certificates: boolean | null;
          language: string | null;
          maps_url: string | null;
          max_registrations_per_user: number | null;
          meeting_id: string | null;
          meeting_link: string | null;
          meeting_password: string | null;
          meeting_platform: string | null;
          moderation_unpublished: boolean;
          org_id: string | null;
          organizer_id: string;
          parent_event_id: string | null;
          payment_instructions: string | null;
          pricing: Json | null;
          promo_video_url: string | null;
          published_at: string | null;
          recurrence_pattern: string | null;
          registration_close_date: string | null;
          registration_open_date: string | null;
          registrations_count: number | null;
          requires_approval: boolean | null;
          requires_registration: boolean;
          reserved_seats: number | null;
          revenue: number | null;
          short_description: string | null;
          show_collaborators: boolean;
          show_partners: boolean;
          show_sponsors: boolean;
          sponsor_tiers: string[] | null;
          start_date: string | null;
          start_time: string | null;
          status: string;
          super_category_id: string | null;
          tenure_id: string | null;
          timezone: string | null;
          title: string;
          total_seats: number | null;
          updated_at: string | null;
          venue_name: string | null;
          views: number | null;
          visibility: string;
          waitlist_capacity: number | null;
          waitlist_enabled: boolean | null;
          website_featured: boolean;
        };
        ComputedFields: never;
        Insert: {
          access_code?: string | null;
          access_code_enc?: string | null;
          access_code_hash?: string | null;
          address?: string | null;
          allow_group_registration?: boolean;
          archived_at?: string | null;
          available_seats?: number | null;
          banner_image?: string | null;
          budget_total?: number | null;
          category?: string | null;
          certificate_template_id?: string | null;
          certificate_type?: string | null;
          check_ins_count?: number | null;
          city?: string | null;
          completion_rate?: number | null;
          country?: string | null;
          created_at?: string | null;
          currency?: string | null;
          custom_field_values?: Json | null;
          custom_form?: Json | null;
          deleted_at?: string | null;
          description?: string | null;
          end_date?: string | null;
          end_time?: string | null;
          event_format_id?: string | null;
          event_type?: string | null;
          extra?: Json | null;
          format?: string | null;
          gallery_images?: string[] | null;
          group_max_size?: number | null;
          group_min_size?: number | null;
          hackathon_enabled?: boolean;
          id?: string;
          is_demo?: boolean;
          is_free?: boolean | null;
          is_recurring?: boolean | null;
          is_test?: boolean;
          issue_certificates?: boolean | null;
          language?: string | null;
          maps_url?: string | null;
          max_registrations_per_user?: number | null;
          meeting_id?: string | null;
          meeting_link?: string | null;
          meeting_password?: string | null;
          meeting_platform?: string | null;
          moderation_unpublished?: boolean;
          org_id?: string | null;
          organizer_id: string;
          parent_event_id?: string | null;
          payment_instructions?: string | null;
          pricing?: Json | null;
          promo_video_url?: string | null;
          published_at?: string | null;
          recurrence_pattern?: string | null;
          registration_close_date?: string | null;
          registration_open_date?: string | null;
          registrations_count?: number | null;
          requires_approval?: boolean | null;
          requires_registration?: boolean;
          reserved_seats?: number | null;
          revenue?: number | null;
          short_description?: string | null;
          show_collaborators?: boolean;
          show_partners?: boolean;
          show_sponsors?: boolean;
          sponsor_tiers?: string[] | null;
          start_date?: string | null;
          start_time?: string | null;
          status?: string;
          super_category_id?: string | null;
          tenure_id?: string | null;
          timezone?: string | null;
          title: string;
          total_seats?: number | null;
          updated_at?: string | null;
          venue_name?: string | null;
          views?: number | null;
          visibility?: string;
          waitlist_capacity?: number | null;
          waitlist_enabled?: boolean | null;
          website_featured?: boolean;
        };
        Update: {
          access_code?: string | null;
          access_code_enc?: string | null;
          access_code_hash?: string | null;
          address?: string | null;
          allow_group_registration?: boolean;
          archived_at?: string | null;
          available_seats?: number | null;
          banner_image?: string | null;
          budget_total?: number | null;
          category?: string | null;
          certificate_template_id?: string | null;
          certificate_type?: string | null;
          check_ins_count?: number | null;
          city?: string | null;
          completion_rate?: number | null;
          country?: string | null;
          created_at?: string | null;
          currency?: string | null;
          custom_field_values?: Json | null;
          custom_form?: Json | null;
          deleted_at?: string | null;
          description?: string | null;
          end_date?: string | null;
          end_time?: string | null;
          event_format_id?: string | null;
          event_type?: string | null;
          extra?: Json | null;
          format?: string | null;
          gallery_images?: string[] | null;
          group_max_size?: number | null;
          group_min_size?: number | null;
          hackathon_enabled?: boolean;
          id?: string;
          is_demo?: boolean;
          is_free?: boolean | null;
          is_recurring?: boolean | null;
          is_test?: boolean;
          issue_certificates?: boolean | null;
          language?: string | null;
          maps_url?: string | null;
          max_registrations_per_user?: number | null;
          meeting_id?: string | null;
          meeting_link?: string | null;
          meeting_password?: string | null;
          meeting_platform?: string | null;
          moderation_unpublished?: boolean;
          org_id?: string | null;
          organizer_id?: string;
          parent_event_id?: string | null;
          payment_instructions?: string | null;
          pricing?: Json | null;
          promo_video_url?: string | null;
          published_at?: string | null;
          recurrence_pattern?: string | null;
          registration_close_date?: string | null;
          registration_open_date?: string | null;
          registrations_count?: number | null;
          requires_approval?: boolean | null;
          requires_registration?: boolean;
          reserved_seats?: number | null;
          revenue?: number | null;
          short_description?: string | null;
          show_collaborators?: boolean;
          show_partners?: boolean;
          show_sponsors?: boolean;
          sponsor_tiers?: string[] | null;
          start_date?: string | null;
          start_time?: string | null;
          status?: string;
          super_category_id?: string | null;
          tenure_id?: string | null;
          timezone?: string | null;
          title?: string;
          total_seats?: number | null;
          updated_at?: string | null;
          venue_name?: string | null;
          views?: number | null;
          visibility?: string;
          waitlist_capacity?: number | null;
          waitlist_enabled?: boolean | null;
          website_featured?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "events_event_format_id_fkey";
            columns: ["event_format_id"];
            isOneToOne: false;
            referencedRelation: "event_categories";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "events_org_id_fkey";
            columns: ["org_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "events_organizer_id_fkey";
            columns: ["organizer_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "events_parent_event_id_fkey";
            columns: ["parent_event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "events_super_category_id_fkey";
            columns: ["super_category_id"];
            isOneToOne: false;
            referencedRelation: "event_categories";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "events_tenure_id_fkey";
            columns: ["tenure_id"];
            isOneToOne: false;
            referencedRelation: "org_tenures";
            referencedColumns: ["id"];
          },
        ];
      };
      feature_overrides: {
        Row: {
          created_at: string | null;
          denied: boolean;
          ended_emailed_at: string | null;
          expires_at: string | null;
          granted_by: string | null;
          id: string;
          module_key: string;
          organizer_id: string | null;
          reason: string | null;
          target_org_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string | null;
          denied?: boolean;
          ended_emailed_at?: string | null;
          expires_at?: string | null;
          granted_by?: string | null;
          id?: string;
          module_key: string;
          organizer_id?: string | null;
          reason?: string | null;
          target_org_id?: string | null;
        };
        Update: {
          created_at?: string | null;
          denied?: boolean;
          ended_emailed_at?: string | null;
          expires_at?: string | null;
          granted_by?: string | null;
          id?: string;
          module_key?: string;
          organizer_id?: string | null;
          reason?: string | null;
          target_org_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "feature_overrides_granted_by_fkey";
            columns: ["granted_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "feature_overrides_organizer_id_fkey";
            columns: ["organizer_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "feature_overrides_target_org_id_fkey";
            columns: ["target_org_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      feedback_analyses: {
        Row: {
          created_at: string;
          event_id: string | null;
          id: string;
          input_hash: string;
          model: string | null;
          organizer_id: string;
          response_count: number;
          result: NonNullable<Json>;
          scope_key: string;
          source: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          event_id?: string | null;
          id?: string;
          input_hash: string;
          model?: string | null;
          organizer_id: string;
          response_count?: number;
          result?: NonNullable<Json>;
          scope_key?: string;
          source?: string;
        };
        Update: {
          created_at?: string;
          event_id?: string | null;
          id?: string;
          input_hash?: string;
          model?: string | null;
          organizer_id?: string;
          response_count?: number;
          result?: NonNullable<Json>;
          scope_key?: string;
          source?: string;
        };
        Relationships: [
          {
            foreignKeyName: "feedback_analyses_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "feedback_analyses_organizer_id_fkey";
            columns: ["organizer_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      hackathon_announcements: {
        Row: {
          body: string;
          created_at: string | null;
          emailed_count: number | null;
          event_id: string;
          extra: Json | null;
          id: string;
          title: string;
          track_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          body: string;
          created_at?: string | null;
          emailed_count?: number | null;
          event_id: string;
          extra?: Json | null;
          id?: string;
          title: string;
          track_id?: string | null;
        };
        Update: {
          body?: string;
          created_at?: string | null;
          emailed_count?: number | null;
          event_id?: string;
          extra?: Json | null;
          id?: string;
          title?: string;
          track_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "hackathon_announcements_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "hackathon_announcements_track_id_fkey";
            columns: ["track_id"];
            isOneToOne: false;
            referencedRelation: "hackathon_tracks";
            referencedColumns: ["id"];
          },
        ];
      };
      hackathon_anomalies: {
        Row: {
          created_at: string | null;
          detail: string | null;
          event_id: string;
          extra: Json | null;
          hackathon_team_id: string | null;
          id: string;
          kind: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string | null;
          detail?: string | null;
          event_id: string;
          extra?: Json | null;
          hackathon_team_id?: string | null;
          id?: string;
          kind?: string | null;
        };
        Update: {
          created_at?: string | null;
          detail?: string | null;
          event_id?: string;
          extra?: Json | null;
          hackathon_team_id?: string | null;
          id?: string;
          kind?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "hackathon_anomalies_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "hackathon_anomalies_hackathon_team_id_fkey";
            columns: ["hackathon_team_id"];
            isOneToOne: false;
            referencedRelation: "hackathon_teams";
            referencedColumns: ["id"];
          },
        ];
      };
      hackathon_attendance: {
        Row: {
          checked_in_at: string | null;
          event_id: string;
          extra: Json | null;
          hackathon_team_id: string | null;
          id: string;
          track_id: string | null;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          checked_in_at?: string | null;
          event_id: string;
          extra?: Json | null;
          hackathon_team_id?: string | null;
          id?: string;
          track_id?: string | null;
          user_id?: string | null;
        };
        Update: {
          checked_in_at?: string | null;
          event_id?: string;
          extra?: Json | null;
          hackathon_team_id?: string | null;
          id?: string;
          track_id?: string | null;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "hackathon_attendance_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "hackathon_attendance_hackathon_team_id_fkey";
            columns: ["hackathon_team_id"];
            isOneToOne: false;
            referencedRelation: "hackathon_teams";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "hackathon_attendance_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      hackathon_config: {
        Row: {
          config_key: string;
          config_value: Json | null;
          enabled: boolean | null;
          event_id: string | null;
          id: string;
          track_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          config_key: string;
          config_value?: Json | null;
          enabled?: boolean | null;
          event_id?: string | null;
          id?: string;
          track_id?: string | null;
        };
        Update: {
          config_key?: string;
          config_value?: Json | null;
          enabled?: boolean | null;
          event_id?: string | null;
          id?: string;
          track_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "hackathon_config_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "hackathon_config_track_id_fkey";
            columns: ["track_id"];
            isOneToOne: false;
            referencedRelation: "hackathon_tracks";
            referencedColumns: ["id"];
          },
        ];
      };
      hackathon_ctf_challenges: {
        Row: {
          attachment_name: string | null;
          attachment_url: string | null;
          category: string | null;
          created_at: string | null;
          description: string | null;
          docker_image: string | null;
          dynamic_flag_salt: string | null;
          event_id: string;
          extra: Json | null;
          flag_type: string | null;
          hints: Json | null;
          id: string;
          points: number | null;
          static_flag: string | null;
          time_limit_minutes: number | null;
          title: string;
          track_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          attachment_name?: string | null;
          attachment_url?: string | null;
          category?: string | null;
          created_at?: string | null;
          description?: string | null;
          docker_image?: string | null;
          dynamic_flag_salt?: string | null;
          event_id: string;
          extra?: Json | null;
          flag_type?: string | null;
          hints?: Json | null;
          id?: string;
          points?: number | null;
          static_flag?: string | null;
          time_limit_minutes?: number | null;
          title: string;
          track_id?: string | null;
        };
        Update: {
          attachment_name?: string | null;
          attachment_url?: string | null;
          category?: string | null;
          created_at?: string | null;
          description?: string | null;
          docker_image?: string | null;
          dynamic_flag_salt?: string | null;
          event_id?: string;
          extra?: Json | null;
          flag_type?: string | null;
          hints?: Json | null;
          id?: string;
          points?: number | null;
          static_flag?: string | null;
          time_limit_minutes?: number | null;
          title?: string;
          track_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "hackathon_ctf_challenges_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "hackathon_ctf_challenges_track_id_fkey";
            columns: ["track_id"];
            isOneToOne: false;
            referencedRelation: "hackathon_tracks";
            referencedColumns: ["id"];
          },
        ];
      };
      hackathon_flag_submissions: {
        Row: {
          challenge_id: string;
          correct: boolean | null;
          extra: Json | null;
          flag_value: string | null;
          hackathon_team_id: string | null;
          id: string;
          submitted_at: string | null;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          challenge_id: string;
          correct?: boolean | null;
          extra?: Json | null;
          flag_value?: string | null;
          hackathon_team_id?: string | null;
          id?: string;
          submitted_at?: string | null;
          user_id?: string | null;
        };
        Update: {
          challenge_id?: string;
          correct?: boolean | null;
          extra?: Json | null;
          flag_value?: string | null;
          hackathon_team_id?: string | null;
          id?: string;
          submitted_at?: string | null;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "hackathon_flag_submissions_challenge_id_fkey";
            columns: ["challenge_id"];
            isOneToOne: false;
            referencedRelation: "hackathon_ctf_challenges";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "hackathon_flag_submissions_hackathon_team_id_fkey";
            columns: ["hackathon_team_id"];
            isOneToOne: false;
            referencedRelation: "hackathon_teams";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "hackathon_flag_submissions_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      hackathon_judge_submission_scores: {
        Row: {
          comment: string;
          created_at: string;
          id: string;
          judge_id: string;
          points: number;
          submission_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          comment?: string;
          created_at?: string;
          id?: string;
          judge_id: string;
          points: number;
          submission_id: string;
          updated_at?: string;
        };
        Update: {
          comment?: string;
          created_at?: string;
          id?: string;
          judge_id?: string;
          points?: number;
          submission_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "hackathon_judge_submission_scores_judge_id_fkey";
            columns: ["judge_id"];
            isOneToOne: false;
            referencedRelation: "hackathon_judges";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "hackathon_judge_submission_scores_submission_id_fkey";
            columns: ["submission_id"];
            isOneToOne: false;
            referencedRelation: "hackathon_task_submissions";
            referencedColumns: ["id"];
          },
        ];
      };
      hackathon_judges: {
        Row: {
          email: string;
          event_id: string;
          extra: Json | null;
          id: string;
          invite_token: string | null;
          invited_at: string | null;
          last_scored_at: string | null;
          name: string;
          track_ids: string[] | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          email: string;
          event_id: string;
          extra?: Json | null;
          id?: string;
          invite_token?: string | null;
          invited_at?: string | null;
          last_scored_at?: string | null;
          name: string;
          track_ids?: string[] | null;
          updated_at?: string;
        };
        Update: {
          email?: string;
          event_id?: string;
          extra?: Json | null;
          id?: string;
          invite_token?: string | null;
          invited_at?: string | null;
          last_scored_at?: string | null;
          name?: string;
          track_ids?: string[] | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "hackathon_judges_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
        ];
      };
      hackathon_mentors: {
        Row: {
          bio: string | null;
          email: string | null;
          event_id: string;
          expertise: string[] | null;
          extra: Json | null;
          id: string;
          name: string;
        };
        ComputedFields: never;
        Insert: {
          bio?: string | null;
          email?: string | null;
          event_id: string;
          expertise?: string[] | null;
          extra?: Json | null;
          id?: string;
          name: string;
        };
        Update: {
          bio?: string | null;
          email?: string | null;
          event_id?: string;
          expertise?: string[] | null;
          extra?: Json | null;
          id?: string;
          name?: string;
        };
        Relationships: [
          {
            foreignKeyName: "hackathon_mentors_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
        ];
      };
      hackathon_phases: {
        Row: {
          closes_at: string | null;
          ends_at: string | null;
          event_id: string;
          extra: Json | null;
          id: string;
          name: string;
          opens_at: string | null;
          order_index: number | null;
          sort_order: number | null;
          starts_at: string | null;
          track_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          closes_at?: string | null;
          ends_at?: string | null;
          event_id: string;
          extra?: Json | null;
          id?: string;
          name: string;
          opens_at?: string | null;
          order_index?: number | null;
          sort_order?: number | null;
          starts_at?: string | null;
          track_id?: string | null;
        };
        Update: {
          closes_at?: string | null;
          ends_at?: string | null;
          event_id?: string;
          extra?: Json | null;
          id?: string;
          name?: string;
          opens_at?: string | null;
          order_index?: number | null;
          sort_order?: number | null;
          starts_at?: string | null;
          track_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "hackathon_phases_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "hackathon_phases_track_id_fkey";
            columns: ["track_id"];
            isOneToOne: false;
            referencedRelation: "hackathon_tracks";
            referencedColumns: ["id"];
          },
        ];
      };
      hackathon_sandboxes: {
        Row: {
          challenge_id: string | null;
          created_at: string | null;
          docker_image: string | null;
          event_id: string | null;
          extra: Json | null;
          hackathon_team_id: string | null;
          id: string;
          instance_url: string | null;
          status: string | null;
          team_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          challenge_id?: string | null;
          created_at?: string | null;
          docker_image?: string | null;
          event_id?: string | null;
          extra?: Json | null;
          hackathon_team_id?: string | null;
          id?: string;
          instance_url?: string | null;
          status?: string | null;
          team_id?: string | null;
        };
        Update: {
          challenge_id?: string | null;
          created_at?: string | null;
          docker_image?: string | null;
          event_id?: string | null;
          extra?: Json | null;
          hackathon_team_id?: string | null;
          id?: string;
          instance_url?: string | null;
          status?: string | null;
          team_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "hackathon_sandboxes_challenge_id_fkey";
            columns: ["challenge_id"];
            isOneToOne: false;
            referencedRelation: "hackathon_ctf_challenges";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "hackathon_sandboxes_hackathon_team_id_fkey";
            columns: ["hackathon_team_id"];
            isOneToOne: false;
            referencedRelation: "hackathon_teams";
            referencedColumns: ["id"];
          },
        ];
      };
      hackathon_schedules: {
        Row: {
          body: string | null;
          event_id: string;
          extra: Json | null;
          id: string;
          schedule_date: string;
          title: string | null;
        };
        ComputedFields: never;
        Insert: {
          body?: string | null;
          event_id: string;
          extra?: Json | null;
          id?: string;
          schedule_date: string;
          title?: string | null;
        };
        Update: {
          body?: string | null;
          event_id?: string;
          extra?: Json | null;
          id?: string;
          schedule_date?: string;
          title?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "hackathon_schedules_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
        ];
      };
      hackathon_scores: {
        Row: {
          category: string;
          comment: string | null;
          extra: Json | null;
          hackathon_team_id: string;
          id: string;
          judge_id: string;
          round: number;
          score: number;
          scored_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          category: string;
          comment?: string | null;
          extra?: Json | null;
          hackathon_team_id: string;
          id?: string;
          judge_id: string;
          round: number;
          score: number;
          scored_at?: string | null;
        };
        Update: {
          category?: string;
          comment?: string | null;
          extra?: Json | null;
          hackathon_team_id?: string;
          id?: string;
          judge_id?: string;
          round?: number;
          score?: number;
          scored_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "hackathon_scores_hackathon_team_id_fkey";
            columns: ["hackathon_team_id"];
            isOneToOne: false;
            referencedRelation: "hackathon_teams";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "hackathon_scores_judge_id_fkey";
            columns: ["judge_id"];
            isOneToOne: false;
            referencedRelation: "hackathon_judges";
            referencedColumns: ["id"];
          },
        ];
      };
      hackathon_settings: {
        Row: {
          event_id: string;
          extra: Json | null;
          livestream_url: string | null;
          max_attachment_mb: number;
          online_mode: boolean | null;
          updated_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          event_id: string;
          extra?: Json | null;
          livestream_url?: string | null;
          max_attachment_mb?: number;
          online_mode?: boolean | null;
          updated_at?: string | null;
        };
        Update: {
          event_id?: string;
          extra?: Json | null;
          livestream_url?: string | null;
          max_attachment_mb?: number;
          online_mode?: boolean | null;
          updated_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "hackathon_settings_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: true;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
        ];
      };
      hackathon_submissions: {
        Row: {
          deck_name: string | null;
          deck_path: string | null;
          demo_video_url: string | null;
          description: string | null;
          extra: Json | null;
          hackathon_team_id: string;
          id: string;
          repo_url: string | null;
          submitted_at: string | null;
          track_id: string;
          unlocked_by_organizer: boolean | null;
          updated_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          deck_name?: string | null;
          deck_path?: string | null;
          demo_video_url?: string | null;
          description?: string | null;
          extra?: Json | null;
          hackathon_team_id: string;
          id?: string;
          repo_url?: string | null;
          submitted_at?: string | null;
          track_id: string;
          unlocked_by_organizer?: boolean | null;
          updated_at?: string | null;
        };
        Update: {
          deck_name?: string | null;
          deck_path?: string | null;
          demo_video_url?: string | null;
          description?: string | null;
          extra?: Json | null;
          hackathon_team_id?: string;
          id?: string;
          repo_url?: string | null;
          submitted_at?: string | null;
          track_id?: string;
          unlocked_by_organizer?: boolean | null;
          updated_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "hackathon_submissions_hackathon_team_id_fkey";
            columns: ["hackathon_team_id"];
            isOneToOne: false;
            referencedRelation: "hackathon_teams";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "hackathon_submissions_track_id_fkey";
            columns: ["track_id"];
            isOneToOne: false;
            referencedRelation: "hackathon_tracks";
            referencedColumns: ["id"];
          },
        ];
      };
      hackathon_task_assignments: {
        Row: {
          hackathon_team_id: string;
          id: string;
          task_id: string;
        };
        ComputedFields: never;
        Insert: {
          hackathon_team_id: string;
          id?: string;
          task_id: string;
        };
        Update: {
          hackathon_team_id?: string;
          id?: string;
          task_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "hackathon_task_assignments_hackathon_team_id_fkey";
            columns: ["hackathon_team_id"];
            isOneToOne: false;
            referencedRelation: "hackathon_teams";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "hackathon_task_assignments_task_id_fkey";
            columns: ["task_id"];
            isOneToOne: false;
            referencedRelation: "hackathon_tasks";
            referencedColumns: ["id"];
          },
        ];
      };
      hackathon_task_completions: {
        Row: {
          attempted_at: string | null;
          extra: NonNullable<Json>;
          hackathon_team_id: string;
          id: string;
          is_correct: boolean | null;
          points_awarded: number | null;
          submitted_flag: string | null;
          task_id: string;
        };
        ComputedFields: never;
        Insert: {
          attempted_at?: string | null;
          extra?: NonNullable<Json>;
          hackathon_team_id: string;
          id?: string;
          is_correct?: boolean | null;
          points_awarded?: number | null;
          submitted_flag?: string | null;
          task_id: string;
        };
        Update: {
          attempted_at?: string | null;
          extra?: NonNullable<Json>;
          hackathon_team_id?: string;
          id?: string;
          is_correct?: boolean | null;
          points_awarded?: number | null;
          submitted_flag?: string | null;
          task_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "hackathon_task_completions_hackathon_team_id_fkey";
            columns: ["hackathon_team_id"];
            isOneToOne: false;
            referencedRelation: "hackathon_teams";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "hackathon_task_completions_task_id_fkey";
            columns: ["task_id"];
            isOneToOne: false;
            referencedRelation: "hackathon_tasks";
            referencedColumns: ["id"];
          },
        ];
      };
      hackathon_task_submissions: {
        Row: {
          created_at: string;
          extra: NonNullable<Json>;
          file_name: string | null;
          file_path: string | null;
          file_size: number | null;
          id: string;
          link_url: string | null;
          mime: string | null;
          organizer_notes: string | null;
          phase_id: string | null;
          points_awarded: number | null;
          review_note: string | null;
          status: string;
          submitted_at: string;
          submitted_by: string | null;
          task_id: string;
          team_id: string;
          text_answer: string | null;
          track_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          extra?: NonNullable<Json>;
          file_name?: string | null;
          file_path?: string | null;
          file_size?: number | null;
          id?: string;
          link_url?: string | null;
          mime?: string | null;
          organizer_notes?: string | null;
          phase_id?: string | null;
          points_awarded?: number | null;
          review_note?: string | null;
          status?: string;
          submitted_at?: string;
          submitted_by?: string | null;
          task_id: string;
          team_id: string;
          text_answer?: string | null;
          track_id: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          extra?: NonNullable<Json>;
          file_name?: string | null;
          file_path?: string | null;
          file_size?: number | null;
          id?: string;
          link_url?: string | null;
          mime?: string | null;
          organizer_notes?: string | null;
          phase_id?: string | null;
          points_awarded?: number | null;
          review_note?: string | null;
          status?: string;
          submitted_at?: string;
          submitted_by?: string | null;
          task_id?: string;
          team_id?: string;
          text_answer?: string | null;
          track_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "hackathon_task_submissions_phase_id_fkey";
            columns: ["phase_id"];
            isOneToOne: false;
            referencedRelation: "hackathon_phases";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "hackathon_task_submissions_submitted_by_fkey";
            columns: ["submitted_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "hackathon_task_submissions_task_id_fkey";
            columns: ["task_id"];
            isOneToOne: false;
            referencedRelation: "hackathon_tasks";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "hackathon_task_submissions_team_id_fkey";
            columns: ["team_id"];
            isOneToOne: false;
            referencedRelation: "hackathon_teams";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "hackathon_task_submissions_track_id_fkey";
            columns: ["track_id"];
            isOneToOne: false;
            referencedRelation: "hackathon_tracks";
            referencedColumns: ["id"];
          },
        ];
      };
      hackathon_tasks: {
        Row: {
          category: string | null;
          challenge_file_name: string | null;
          challenge_file_path: string | null;
          created_at: string | null;
          description: string | null;
          extra: NonNullable<Json>;
          flag_hash: string | null;
          hints: Json | null;
          id: string;
          is_random: boolean | null;
          phase_id: string | null;
          points: number | null;
          time_limit_minutes: number | null;
          title: string;
          track_id: string;
        };
        ComputedFields: never;
        Insert: {
          category?: string | null;
          challenge_file_name?: string | null;
          challenge_file_path?: string | null;
          created_at?: string | null;
          description?: string | null;
          extra?: NonNullable<Json>;
          flag_hash?: string | null;
          hints?: Json | null;
          id?: string;
          is_random?: boolean | null;
          phase_id?: string | null;
          points?: number | null;
          time_limit_minutes?: number | null;
          title: string;
          track_id: string;
        };
        Update: {
          category?: string | null;
          challenge_file_name?: string | null;
          challenge_file_path?: string | null;
          created_at?: string | null;
          description?: string | null;
          extra?: NonNullable<Json>;
          flag_hash?: string | null;
          hints?: Json | null;
          id?: string;
          is_random?: boolean | null;
          phase_id?: string | null;
          points?: number | null;
          time_limit_minutes?: number | null;
          title?: string;
          track_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "hackathon_tasks_phase_id_fkey";
            columns: ["phase_id"];
            isOneToOne: false;
            referencedRelation: "hackathon_phases";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "hackathon_tasks_track_id_fkey";
            columns: ["track_id"];
            isOneToOne: false;
            referencedRelation: "hackathon_tracks";
            referencedColumns: ["id"];
          },
        ];
      };
      hackathon_team_members: {
        Row: {
          email: string | null;
          event_id: string | null;
          extra: Json | null;
          hackathon_team_id: string;
          id: string;
          is_owner: boolean | null;
          joined_at: string | null;
          name: string | null;
          registration_id: string | null;
          role: string | null;
          skills: string[] | null;
          status: string | null;
          track_id: string | null;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          email?: string | null;
          event_id?: string | null;
          extra?: Json | null;
          hackathon_team_id: string;
          id?: string;
          is_owner?: boolean | null;
          joined_at?: string | null;
          name?: string | null;
          registration_id?: string | null;
          role?: string | null;
          skills?: string[] | null;
          status?: string | null;
          track_id?: string | null;
          user_id?: string | null;
        };
        Update: {
          email?: string | null;
          event_id?: string | null;
          extra?: Json | null;
          hackathon_team_id?: string;
          id?: string;
          is_owner?: boolean | null;
          joined_at?: string | null;
          name?: string | null;
          registration_id?: string | null;
          role?: string | null;
          skills?: string[] | null;
          status?: string | null;
          track_id?: string | null;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "hackathon_team_members_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "hackathon_team_members_hackathon_team_id_fkey";
            columns: ["hackathon_team_id"];
            isOneToOne: false;
            referencedRelation: "hackathon_teams";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "hackathon_team_members_registration_id_fkey";
            columns: ["registration_id"];
            isOneToOne: false;
            referencedRelation: "registrations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "hackathon_team_members_track_id_fkey";
            columns: ["track_id"];
            isOneToOne: false;
            referencedRelation: "hackathon_tracks";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "hackathon_team_members_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      hackathon_team_task_starts: {
        Row: {
          id: string;
          started_at: string;
          task_id: string;
          team_id: string;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          started_at?: string;
          task_id: string;
          team_id: string;
        };
        Update: {
          id?: string;
          started_at?: string;
          task_id?: string;
          team_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "hackathon_team_task_starts_task_id_fkey";
            columns: ["task_id"];
            isOneToOne: false;
            referencedRelation: "hackathon_tasks";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "hackathon_team_task_starts_team_id_fkey";
            columns: ["team_id"];
            isOneToOne: false;
            referencedRelation: "hackathon_teams";
            referencedColumns: ["id"];
          },
        ];
      };
      hackathon_teams: {
        Row: {
          access_code_hash: string | null;
          created_at: string | null;
          eliminated_at_round: number | null;
          event_id: string;
          extra: Json | null;
          fee_proof_path: string | null;
          fee_status: string | null;
          id: string;
          is_test: boolean;
          join_code: string;
          looking_for_members: boolean | null;
          member_registration_ids: string[] | null;
          name: string;
          needed_skills: string[] | null;
          round: number | null;
          rules_acknowledged_at: string | null;
          scores: Json | null;
          status: string | null;
          track_id: string;
          updated_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          access_code_hash?: string | null;
          created_at?: string | null;
          eliminated_at_round?: number | null;
          event_id: string;
          extra?: Json | null;
          fee_proof_path?: string | null;
          fee_status?: string | null;
          id?: string;
          is_test?: boolean;
          join_code: string;
          looking_for_members?: boolean | null;
          member_registration_ids?: string[] | null;
          name: string;
          needed_skills?: string[] | null;
          round?: number | null;
          rules_acknowledged_at?: string | null;
          scores?: Json | null;
          status?: string | null;
          track_id: string;
          updated_at?: string | null;
        };
        Update: {
          access_code_hash?: string | null;
          created_at?: string | null;
          eliminated_at_round?: number | null;
          event_id?: string;
          extra?: Json | null;
          fee_proof_path?: string | null;
          fee_status?: string | null;
          id?: string;
          is_test?: boolean;
          join_code?: string;
          looking_for_members?: boolean | null;
          member_registration_ids?: string[] | null;
          name?: string;
          needed_skills?: string[] | null;
          round?: number | null;
          rules_acknowledged_at?: string | null;
          scores?: Json | null;
          status?: string | null;
          track_id?: string;
          updated_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "hackathon_teams_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "hackathon_teams_track_id_fkey";
            columns: ["track_id"];
            isOneToOne: false;
            referencedRelation: "hackathon_tracks";
            referencedColumns: ["id"];
          },
        ];
      };
      hackathon_track_prizes: {
        Row: {
          amount: string | null;
          description: string | null;
          id: string;
          order_index: number;
          position_label: string;
          track_id: string;
        };
        ComputedFields: never;
        Insert: {
          amount?: string | null;
          description?: string | null;
          id?: string;
          order_index?: number;
          position_label: string;
          track_id: string;
        };
        Update: {
          amount?: string | null;
          description?: string | null;
          id?: string;
          order_index?: number;
          position_label?: string;
          track_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "hackathon_track_prizes_track_id_fkey";
            columns: ["track_id"];
            isOneToOne: false;
            referencedRelation: "hackathon_tracks";
            referencedColumns: ["id"];
          },
        ];
      };
      hackathon_tracks: {
        Row: {
          closes_at: string | null;
          created_at: string | null;
          currency: string | null;
          current_round: number | null;
          description: string | null;
          discount_expires_at: string | null;
          discount_note: string | null;
          discount_percent: number | null;
          ended_at: string | null;
          event_id: string;
          extra: Json | null;
          fee: number | null;
          id: string;
          image_url: string | null;
          instructions: string | null;
          instructions_file_name: string | null;
          instructions_file_path: string | null;
          is_test: boolean;
          kind: string;
          max_team_size: number | null;
          min_team_size: number | null;
          name: string;
          opens_at: string | null;
          organizer_id: string | null;
          policies: string | null;
          prize_pool: string | null;
          registration_closes_at: string | null;
          roster_locks_at: string | null;
          rubric: Json | null;
          rules_file_name: string | null;
          rules_file_path: string | null;
          rules_text: string | null;
          status: string;
          submission_deadline_at: string | null;
          updated_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          closes_at?: string | null;
          created_at?: string | null;
          currency?: string | null;
          current_round?: number | null;
          description?: string | null;
          discount_expires_at?: string | null;
          discount_note?: string | null;
          discount_percent?: number | null;
          ended_at?: string | null;
          event_id: string;
          extra?: Json | null;
          fee?: number | null;
          id?: string;
          image_url?: string | null;
          instructions?: string | null;
          instructions_file_name?: string | null;
          instructions_file_path?: string | null;
          is_test?: boolean;
          kind?: string;
          max_team_size?: number | null;
          min_team_size?: number | null;
          name: string;
          opens_at?: string | null;
          organizer_id?: string | null;
          policies?: string | null;
          prize_pool?: string | null;
          registration_closes_at?: string | null;
          roster_locks_at?: string | null;
          rubric?: Json | null;
          rules_file_name?: string | null;
          rules_file_path?: string | null;
          rules_text?: string | null;
          status?: string;
          submission_deadline_at?: string | null;
          updated_at?: string | null;
        };
        Update: {
          closes_at?: string | null;
          created_at?: string | null;
          currency?: string | null;
          current_round?: number | null;
          description?: string | null;
          discount_expires_at?: string | null;
          discount_note?: string | null;
          discount_percent?: number | null;
          ended_at?: string | null;
          event_id?: string;
          extra?: Json | null;
          fee?: number | null;
          id?: string;
          image_url?: string | null;
          instructions?: string | null;
          instructions_file_name?: string | null;
          instructions_file_path?: string | null;
          is_test?: boolean;
          kind?: string;
          max_team_size?: number | null;
          min_team_size?: number | null;
          name?: string;
          opens_at?: string | null;
          organizer_id?: string | null;
          policies?: string | null;
          prize_pool?: string | null;
          registration_closes_at?: string | null;
          roster_locks_at?: string | null;
          rubric?: Json | null;
          rules_file_name?: string | null;
          rules_file_path?: string | null;
          rules_text?: string | null;
          status?: string;
          submission_deadline_at?: string | null;
          updated_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "hackathon_tracks_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "hackathon_tracks_organizer_id_fkey";
            columns: ["organizer_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      institutes: {
        Row: {
          created_at: string;
          id: string;
          name: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          name: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          name?: string;
        };
        Relationships: [];
      };
      integration_capabilities: {
        Row: {
          capability: string;
          connection_id: string;
          enabled: boolean;
          settings: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          capability: string;
          connection_id: string;
          enabled?: boolean;
          settings?: NonNullable<Json>;
        };
        Update: {
          capability?: string;
          connection_id?: string;
          enabled?: boolean;
          settings?: NonNullable<Json>;
        };
        Relationships: [
          {
            foreignKeyName: "integration_capabilities_connection_id_fkey";
            columns: ["connection_id"];
            isOneToOne: false;
            referencedRelation: "integration_connections";
            referencedColumns: ["id"];
          },
        ];
      };
      integration_connections: {
        Row: {
          avatar_url: string | null;
          connected_at: string;
          connected_by: string | null;
          daily_limit: number;
          display_name: string | null;
          granted_scopes: string[];
          id: string;
          is_workspace: boolean;
          last_error: string | null;
          last_error_at: string | null;
          last_used_at: string | null;
          owner_id: string;
          owner_type: string;
          per_minute_limit: number;
          provider: string;
          provider_account_id: string;
          provider_email: string;
          quota_exhausted_until: string | null;
          sending_paused_reason: string | null;
          sending_paused_until: string | null;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          avatar_url?: string | null;
          connected_at?: string;
          connected_by?: string | null;
          daily_limit?: number;
          display_name?: string | null;
          granted_scopes?: string[];
          id?: string;
          is_workspace?: boolean;
          last_error?: string | null;
          last_error_at?: string | null;
          last_used_at?: string | null;
          owner_id: string;
          owner_type: string;
          per_minute_limit?: number;
          provider: string;
          provider_account_id: string;
          provider_email: string;
          quota_exhausted_until?: string | null;
          sending_paused_reason?: string | null;
          sending_paused_until?: string | null;
          status?: string;
        };
        Update: {
          avatar_url?: string | null;
          connected_at?: string;
          connected_by?: string | null;
          daily_limit?: number;
          display_name?: string | null;
          granted_scopes?: string[];
          id?: string;
          is_workspace?: boolean;
          last_error?: string | null;
          last_error_at?: string | null;
          last_used_at?: string | null;
          owner_id?: string;
          owner_type?: string;
          per_minute_limit?: number;
          provider?: string;
          provider_account_id?: string;
          provider_email?: string;
          quota_exhausted_until?: string | null;
          sending_paused_reason?: string | null;
          sending_paused_until?: string | null;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "integration_connections_connected_by_fkey";
            columns: ["connected_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      integration_secrets: {
        Row: {
          connection_id: string;
          encrypted_refresh_token: string;
          key_version: number;
          rotated_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          connection_id: string;
          encrypted_refresh_token: string;
          key_version?: number;
          rotated_at?: string | null;
        };
        Update: {
          connection_id?: string;
          encrypted_refresh_token?: string;
          key_version?: number;
          rotated_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "integration_secrets_connection_id_fkey";
            columns: ["connection_id"];
            isOneToOne: true;
            referencedRelation: "integration_connections";
            referencedColumns: ["id"];
          },
        ];
      };
      legal_document_versions: {
        Row: {
          body_md: string;
          change_summary: string | null;
          document_id: string;
          effective_date: string | null;
          id: string;
          published_at: string;
          published_by: string | null;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          body_md?: string;
          change_summary?: string | null;
          document_id: string;
          effective_date?: string | null;
          id?: string;
          published_at?: string;
          published_by?: string | null;
          version: number;
        };
        Update: {
          body_md?: string;
          change_summary?: string | null;
          document_id?: string;
          effective_date?: string | null;
          id?: string;
          published_at?: string;
          published_by?: string | null;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "legal_document_versions_document_id_fkey";
            columns: ["document_id"];
            isOneToOne: false;
            referencedRelation: "legal_documents";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "legal_document_versions_published_by_fkey";
            columns: ["published_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      legal_documents: {
        Row: {
          current_version_id: string | null;
          id: string;
          slug: string;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          current_version_id?: string | null;
          id?: string;
          slug: string;
          title: string;
        };
        Update: {
          current_version_id?: string | null;
          id?: string;
          slug?: string;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: "legal_documents_current_version_id_fkey";
            columns: ["current_version_id"];
            isOneToOne: false;
            referencedRelation: "legal_document_versions";
            referencedColumns: ["id"];
          },
        ];
      };
      linked_files: {
        Row: {
          added_at: string;
          added_by: string | null;
          connection_id: string;
          entity_id: string;
          entity_type: string;
          icon_url: string | null;
          id: string;
          last_checked_at: string | null;
          mime_type: string;
          owner_id: string;
          owner_type: string;
          provider_file_id: string;
          provider_modified_at: string | null;
          status: string;
          title: string;
          web_url: string | null;
        };
        ComputedFields: never;
        Insert: {
          added_at?: string;
          added_by?: string | null;
          connection_id: string;
          entity_id: string;
          entity_type: string;
          icon_url?: string | null;
          id?: string;
          last_checked_at?: string | null;
          mime_type: string;
          owner_id: string;
          owner_type: string;
          provider_file_id: string;
          provider_modified_at?: string | null;
          status?: string;
          title: string;
          web_url?: string | null;
        };
        Update: {
          added_at?: string;
          added_by?: string | null;
          connection_id?: string;
          entity_id?: string;
          entity_type?: string;
          icon_url?: string | null;
          id?: string;
          last_checked_at?: string | null;
          mime_type?: string;
          owner_id?: string;
          owner_type?: string;
          provider_file_id?: string;
          provider_modified_at?: string | null;
          status?: string;
          title?: string;
          web_url?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "linked_files_connection_id_fkey";
            columns: ["connection_id"];
            isOneToOne: false;
            referencedRelation: "integration_connections";
            referencedColumns: ["id"];
          },
        ];
      };
      marketing_consents: {
        Row: {
          email: string;
          granted_at: string;
          id: string;
          scope: string;
          source: string | null;
          unsubscribe_token_hash: string | null;
          user_id: string | null;
          withdrawn_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          email: string;
          granted_at?: string;
          id?: string;
          scope: string;
          source?: string | null;
          unsubscribe_token_hash?: string | null;
          user_id?: string | null;
          withdrawn_at?: string | null;
        };
        Update: {
          email?: string;
          granted_at?: string;
          id?: string;
          scope?: string;
          source?: string | null;
          unsubscribe_token_hash?: string | null;
          user_id?: string | null;
          withdrawn_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "marketing_consents_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      moderation_logs: {
        Row: {
          action: string;
          admin_email: string | null;
          admin_id: string | null;
          created_at: string | null;
          extra: Json | null;
          id: string;
          reason: string | null;
          target_id: string;
          target_label: string | null;
          target_type: string;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          admin_email?: string | null;
          admin_id?: string | null;
          created_at?: string | null;
          extra?: Json | null;
          id?: string;
          reason?: string | null;
          target_id: string;
          target_label?: string | null;
          target_type: string;
        };
        Update: {
          action?: string;
          admin_email?: string | null;
          admin_id?: string | null;
          created_at?: string | null;
          extra?: Json | null;
          id?: string;
          reason?: string | null;
          target_id?: string;
          target_label?: string | null;
          target_type?: string;
        };
        Relationships: [
          {
            foreignKeyName: "moderation_logs_admin_id_fkey";
            columns: ["admin_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      module_catalog: {
        Row: {
          category: string;
          description: string;
          key: string;
          label: string;
          sort: number;
        };
        ComputedFields: never;
        Insert: {
          category: string;
          description?: string;
          key: string;
          label: string;
          sort?: number;
        };
        Update: {
          category?: string;
          description?: string;
          key?: string;
          label?: string;
          sort?: number;
        };
        Relationships: [];
      };
      module_limits: {
        Row: {
          id: string;
          limit_value: number | null;
          metric: string;
          module_key: string;
          period: string;
          plan_key: string | null;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          limit_value?: number | null;
          metric: string;
          module_key: string;
          period: string;
          plan_key?: string | null;
        };
        Update: {
          id?: string;
          limit_value?: number | null;
          metric?: string;
          module_key?: string;
          period?: string;
          plan_key?: string | null;
        };
        Relationships: [];
      };
      module_usage: {
        Row: {
          scope_key: string;
          updated_at: string;
          used: number;
        };
        ComputedFields: never;
        Insert: {
          scope_key: string;
          updated_at?: string;
          used?: number;
        };
        Update: {
          scope_key?: string;
          updated_at?: string;
          used?: number;
        };
        Relationships: [];
      };
      modules: {
        Row: {
          audience: string;
          category: string | null;
          coming_soon: boolean;
          created_at: string;
          depends_on: string[];
          description: string | null;
          highlights: string[];
          is_active: boolean;
          key: string;
          name: string;
          price_monthly_pkr: number | null;
          price_monthly_usd: number | null;
          price_yearly_pkr: number | null;
          price_yearly_usd: number | null;
          show_on_site: boolean;
          sort_order: number;
          tagline: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          audience?: string;
          category?: string | null;
          coming_soon?: boolean;
          created_at?: string;
          depends_on?: string[];
          description?: string | null;
          highlights?: string[];
          is_active?: boolean;
          key: string;
          name: string;
          price_monthly_pkr?: number | null;
          price_monthly_usd?: number | null;
          price_yearly_pkr?: number | null;
          price_yearly_usd?: number | null;
          show_on_site?: boolean;
          sort_order?: number;
          tagline?: string | null;
          updated_at?: string;
        };
        Update: {
          audience?: string;
          category?: string | null;
          coming_soon?: boolean;
          created_at?: string;
          depends_on?: string[];
          description?: string | null;
          highlights?: string[];
          is_active?: boolean;
          key?: string;
          name?: string;
          price_monthly_pkr?: number | null;
          price_monthly_usd?: number | null;
          price_yearly_pkr?: number | null;
          price_yearly_usd?: number | null;
          show_on_site?: boolean;
          sort_order?: number;
          tagline?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      notification_templates: {
        Row: {
          body: string;
          default_channels: string[] | null;
          extra: Json | null;
          id: string;
          key: string;
          subject: string | null;
        };
        ComputedFields: never;
        Insert: {
          body: string;
          default_channels?: string[] | null;
          extra?: Json | null;
          id?: string;
          key: string;
          subject?: string | null;
        };
        Update: {
          body?: string;
          default_channels?: string[] | null;
          extra?: Json | null;
          id?: string;
          key?: string;
          subject?: string | null;
        };
        Relationships: [];
      };
      notifications: {
        Row: {
          action: string | null;
          channel: string | null;
          created_at: string | null;
          deep_link: string | null;
          event_id: string | null;
          extra: Json | null;
          id: string;
          message: string;
          notification_id: string | null;
          priority: string | null;
          read_at: string | null;
          registration_id: string | null;
          related_event_id: string | null;
          status: string | null;
          title: string;
          type: string;
          updated_at: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          action?: string | null;
          channel?: string | null;
          created_at?: string | null;
          deep_link?: string | null;
          event_id?: string | null;
          extra?: Json | null;
          id?: string;
          message: string;
          notification_id?: string | null;
          priority?: string | null;
          read_at?: string | null;
          registration_id?: string | null;
          related_event_id?: string | null;
          status?: string | null;
          title: string;
          type: string;
          updated_at?: string | null;
          user_id: string;
        };
        Update: {
          action?: string | null;
          channel?: string | null;
          created_at?: string | null;
          deep_link?: string | null;
          event_id?: string | null;
          extra?: Json | null;
          id?: string;
          message?: string;
          notification_id?: string | null;
          priority?: string | null;
          read_at?: string | null;
          registration_id?: string | null;
          related_event_id?: string | null;
          status?: string | null;
          title?: string;
          type?: string;
          updated_at?: string | null;
          user_id?: string;
        };
        Relationships: [];
      };
      oauth_states: {
        Row: {
          capability: string;
          code_verifier_enc: string;
          created_at: string;
          expires_at: string;
          id: string;
          owner_id: string;
          owner_type: string;
          return_to: string;
          state_hash: string;
          used_at: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          capability: string;
          code_verifier_enc: string;
          created_at?: string;
          expires_at: string;
          id?: string;
          owner_id: string;
          owner_type: string;
          return_to: string;
          state_hash: string;
          used_at?: string | null;
          user_id: string;
        };
        Update: {
          capability?: string;
          code_verifier_enc?: string;
          created_at?: string;
          expires_at?: string;
          id?: string;
          owner_id?: string;
          owner_type?: string;
          return_to?: string;
          state_hash?: string;
          used_at?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "oauth_states_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      org_announcements: {
        Row: {
          audience: string | null;
          body: string;
          broadcast_to_all: boolean | null;
          channels: string[];
          club_ids: string[];
          created_at: string | null;
          created_by: string | null;
          department_id: string | null;
          id: string;
          org_id: string | null;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          audience?: string | null;
          body: string;
          broadcast_to_all?: boolean | null;
          channels?: string[];
          club_ids?: string[];
          created_at?: string | null;
          created_by?: string | null;
          department_id?: string | null;
          id?: string;
          org_id?: string | null;
          title: string;
        };
        Update: {
          audience?: string | null;
          body?: string;
          broadcast_to_all?: boolean | null;
          channels?: string[];
          club_ids?: string[];
          created_at?: string | null;
          created_by?: string | null;
          department_id?: string | null;
          id?: string;
          org_id?: string | null;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: "org_announcements_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "org_announcements_department_id_fkey";
            columns: ["department_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "org_announcements_org_id_fkey";
            columns: ["org_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      org_memberships: {
        Row: {
          extra: Json | null;
          id: string;
          joined_at: string | null;
          org_id: string;
          role: string;
          title: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          extra?: Json | null;
          id?: string;
          joined_at?: string | null;
          org_id: string;
          role: string;
          title?: string | null;
          user_id: string;
        };
        Update: {
          extra?: Json | null;
          id?: string;
          joined_at?: string | null;
          org_id?: string;
          role?: string;
          title?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "org_memberships_org_id_fkey";
            columns: ["org_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "org_memberships_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      org_module_access: {
        Row: {
          enabled: boolean | null;
          granted_by: string | null;
          id: string;
          module_key: string;
          org_id: string;
        };
        ComputedFields: never;
        Insert: {
          enabled?: boolean | null;
          granted_by?: string | null;
          id?: string;
          module_key: string;
          org_id: string;
        };
        Update: {
          enabled?: boolean | null;
          granted_by?: string | null;
          id?: string;
          module_key?: string;
          org_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "org_module_access_granted_by_fkey";
            columns: ["granted_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "org_module_access_org_id_fkey";
            columns: ["org_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      org_requests: {
        Row: {
          attachment_name: string | null;
          attachment_path: string | null;
          attachment_url: string | null;
          created_at: string | null;
          details: string | null;
          id: string;
          org_id: string;
          request_type: string;
          requested_amount: number | null;
          requested_by: string | null;
          review_note: string | null;
          reviewed_by: string | null;
          status: string | null;
          title: string;
          updated_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          attachment_name?: string | null;
          attachment_path?: string | null;
          attachment_url?: string | null;
          created_at?: string | null;
          details?: string | null;
          id?: string;
          org_id: string;
          request_type: string;
          requested_amount?: number | null;
          requested_by?: string | null;
          review_note?: string | null;
          reviewed_by?: string | null;
          status?: string | null;
          title: string;
          updated_at?: string | null;
        };
        Update: {
          attachment_name?: string | null;
          attachment_path?: string | null;
          attachment_url?: string | null;
          created_at?: string | null;
          details?: string | null;
          id?: string;
          org_id?: string;
          request_type?: string;
          requested_amount?: number | null;
          requested_by?: string | null;
          review_note?: string | null;
          reviewed_by?: string | null;
          status?: string | null;
          title?: string;
          updated_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "org_requests_org_id_fkey";
            columns: ["org_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "org_requests_requested_by_fkey";
            columns: ["requested_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "org_requests_reviewed_by_fkey";
            columns: ["reviewed_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      org_tenures: {
        Row: {
          created_at: string | null;
          end_date: string;
          id: string;
          is_current: boolean | null;
          label: string;
          org_id: string;
          start_date: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string | null;
          end_date: string;
          id?: string;
          is_current?: boolean | null;
          label: string;
          org_id: string;
          start_date: string;
        };
        Update: {
          created_at?: string | null;
          end_date?: string;
          id?: string;
          is_current?: boolean | null;
          label?: string;
          org_id?: string;
          start_date?: string;
        };
        Relationships: [
          {
            foreignKeyName: "org_tenures_org_id_fkey";
            columns: ["org_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      organizations: {
        Row: {
          address: Json | null;
          connections_google_disabled: boolean;
          connections_google_disabled_reason: string | null;
          contact_email: string | null;
          contact_phone: string | null;
          cover_image_url: string | null;
          created_at: string | null;
          description: string | null;
          established_year: number | null;
          extra: Json | null;
          id: string;
          institute_id: string | null;
          is_demo: boolean;
          is_test: boolean;
          is_verified: boolean | null;
          logo_url: string | null;
          name: string;
          org_type: string;
          owner_user_id: string | null;
          parent_org_id: string | null;
          social_links: Json | null;
          updated_at: string | null;
          verification_level: string | null;
          website_url: string | null;
        };
        ComputedFields: never;
        Insert: {
          address?: Json | null;
          connections_google_disabled?: boolean;
          connections_google_disabled_reason?: string | null;
          contact_email?: string | null;
          contact_phone?: string | null;
          cover_image_url?: string | null;
          created_at?: string | null;
          description?: string | null;
          established_year?: number | null;
          extra?: Json | null;
          id?: string;
          institute_id?: string | null;
          is_demo?: boolean;
          is_test?: boolean;
          is_verified?: boolean | null;
          logo_url?: string | null;
          name: string;
          org_type: string;
          owner_user_id?: string | null;
          parent_org_id?: string | null;
          social_links?: Json | null;
          updated_at?: string | null;
          verification_level?: string | null;
          website_url?: string | null;
        };
        Update: {
          address?: Json | null;
          connections_google_disabled?: boolean;
          connections_google_disabled_reason?: string | null;
          contact_email?: string | null;
          contact_phone?: string | null;
          cover_image_url?: string | null;
          created_at?: string | null;
          description?: string | null;
          established_year?: number | null;
          extra?: Json | null;
          id?: string;
          institute_id?: string | null;
          is_demo?: boolean;
          is_test?: boolean;
          is_verified?: boolean | null;
          logo_url?: string | null;
          name?: string;
          org_type?: string;
          owner_user_id?: string | null;
          parent_org_id?: string | null;
          social_links?: Json | null;
          updated_at?: string | null;
          verification_level?: string | null;
          website_url?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "organizations_institute_id_fkey";
            columns: ["institute_id"];
            isOneToOne: false;
            referencedRelation: "institutes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "organizations_owner_user_id_fkey";
            columns: ["owner_user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "organizations_parent_org_id_fkey";
            columns: ["parent_org_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      organizer_email_connections: {
        Row: {
          created_at: string;
          created_by: string;
          from_email: string;
          from_name: string | null;
          google_account_email: string | null;
          id: string;
          last_error: string | null;
          last_tested_at: string | null;
          organizer_id: string;
          provider: string;
          provisioned_by: string | null;
          secrets_ciphertext: string | null;
          smtp_host: string | null;
          smtp_port: number | null;
          smtp_secure: boolean | null;
          smtp_user: string | null;
          status: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string;
          from_email: string;
          from_name?: string | null;
          google_account_email?: string | null;
          id?: string;
          last_error?: string | null;
          last_tested_at?: string | null;
          organizer_id: string;
          provider: string;
          provisioned_by?: string | null;
          secrets_ciphertext?: string | null;
          smtp_host?: string | null;
          smtp_port?: number | null;
          smtp_secure?: boolean | null;
          smtp_user?: string | null;
          status?: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string;
          from_email?: string;
          from_name?: string | null;
          google_account_email?: string | null;
          id?: string;
          last_error?: string | null;
          last_tested_at?: string | null;
          organizer_id?: string;
          provider?: string;
          provisioned_by?: string | null;
          secrets_ciphertext?: string | null;
          smtp_host?: string | null;
          smtp_port?: number | null;
          smtp_secure?: boolean | null;
          smtp_user?: string | null;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "organizer_email_connections_organizer_id_fkey";
            columns: ["organizer_id"];
            isOneToOne: true;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "organizer_email_connections_provisioned_by_fkey";
            columns: ["provisioned_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      organizer_profiles: {
        Row: {
          account_number: string | null;
          account_title: string | null;
          auto_publish_events: boolean | null;
          average_rating: number | null;
          bank_name: string | null;
          cancelled_events: number | null;
          completed_events: number | null;
          default_allow_waitlist: boolean | null;
          default_certificate_template_id: string | null;
          default_require_approval: boolean | null;
          event_types: string[];
          extra: Json | null;
          iban: string | null;
          is_test: boolean;
          is_verified: boolean | null;
          media_bytes_used: number;
          minimum_payout: number | null;
          org_id: string | null;
          org_name: string | null;
          payout_schedule: string | null;
          plan_auto_renew: boolean | null;
          plan_expires_at: string | null;
          plan_features: string[] | null;
          plan_type: string | null;
          published_events: number | null;
          recovery_contact: string | null;
          review_status: string | null;
          specialties: string[] | null;
          storage_bytes_used: number;
          timezone: string | null;
          total_attendees: number | null;
          total_events_created: number | null;
          total_revenue: number | null;
          total_spent_on_vendors: number | null;
          total_vendors_hired: number | null;
          updated_at: string | null;
          user_id: string;
          username: string | null;
          verification_level: string | null;
        };
        ComputedFields: never;
        Insert: {
          account_number?: string | null;
          account_title?: string | null;
          auto_publish_events?: boolean | null;
          average_rating?: number | null;
          bank_name?: string | null;
          cancelled_events?: number | null;
          completed_events?: number | null;
          default_allow_waitlist?: boolean | null;
          default_certificate_template_id?: string | null;
          default_require_approval?: boolean | null;
          event_types?: string[];
          extra?: Json | null;
          iban?: string | null;
          is_test?: boolean;
          is_verified?: boolean | null;
          media_bytes_used?: number;
          minimum_payout?: number | null;
          org_id?: string | null;
          org_name?: string | null;
          payout_schedule?: string | null;
          plan_auto_renew?: boolean | null;
          plan_expires_at?: string | null;
          plan_features?: string[] | null;
          plan_type?: string | null;
          published_events?: number | null;
          recovery_contact?: string | null;
          review_status?: string | null;
          specialties?: string[] | null;
          storage_bytes_used?: number;
          timezone?: string | null;
          total_attendees?: number | null;
          total_events_created?: number | null;
          total_revenue?: number | null;
          total_spent_on_vendors?: number | null;
          total_vendors_hired?: number | null;
          updated_at?: string | null;
          user_id: string;
          username?: string | null;
          verification_level?: string | null;
        };
        Update: {
          account_number?: string | null;
          account_title?: string | null;
          auto_publish_events?: boolean | null;
          average_rating?: number | null;
          bank_name?: string | null;
          cancelled_events?: number | null;
          completed_events?: number | null;
          default_allow_waitlist?: boolean | null;
          default_certificate_template_id?: string | null;
          default_require_approval?: boolean | null;
          event_types?: string[];
          extra?: Json | null;
          iban?: string | null;
          is_test?: boolean;
          is_verified?: boolean | null;
          media_bytes_used?: number;
          minimum_payout?: number | null;
          org_id?: string | null;
          org_name?: string | null;
          payout_schedule?: string | null;
          plan_auto_renew?: boolean | null;
          plan_expires_at?: string | null;
          plan_features?: string[] | null;
          plan_type?: string | null;
          published_events?: number | null;
          recovery_contact?: string | null;
          review_status?: string | null;
          specialties?: string[] | null;
          storage_bytes_used?: number;
          timezone?: string | null;
          total_attendees?: number | null;
          total_events_created?: number | null;
          total_revenue?: number | null;
          total_spent_on_vendors?: number | null;
          total_vendors_hired?: number | null;
          updated_at?: string | null;
          user_id?: string;
          username?: string | null;
          verification_level?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "organizer_profiles_org_id_fkey";
            columns: ["org_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "organizer_profiles_plan_type_fkey";
            columns: ["plan_type"];
            isOneToOne: false;
            referencedRelation: "subscription_plans";
            referencedColumns: ["key"];
          },
          {
            foreignKeyName: "organizer_profiles_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      partner_types: {
        Row: {
          created_at: string;
          description: string;
          id: string;
          label: string;
          organizer_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          description?: string;
          id?: string;
          label: string;
          organizer_id: string;
        };
        Update: {
          created_at?: string;
          description?: string;
          id?: string;
          label?: string;
          organizer_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "partner_types_organizer_id_fkey";
            columns: ["organizer_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      payments: {
        Row: {
          created_at: string | null;
          currency: string | null;
          exchange_rate: number | null;
          extra: Json | null;
          id: string;
          payer_id: string | null;
          payment_method_details: Json | null;
          payment_method_type: string | null;
          platform_fee: number | null;
          purpose: string;
          receiver_id: string | null;
          reference_id: string | null;
          reference_type: string | null;
          screenshot_uploaded_at: string | null;
          screenshot_url: string | null;
          screenshot_verified: boolean | null;
          status: string;
          subtotal: number | null;
          tax: number | null;
          total_amount: number;
          updated_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string | null;
          currency?: string | null;
          exchange_rate?: number | null;
          extra?: Json | null;
          id?: string;
          payer_id?: string | null;
          payment_method_details?: Json | null;
          payment_method_type?: string | null;
          platform_fee?: number | null;
          purpose: string;
          receiver_id?: string | null;
          reference_id?: string | null;
          reference_type?: string | null;
          screenshot_uploaded_at?: string | null;
          screenshot_url?: string | null;
          screenshot_verified?: boolean | null;
          status?: string;
          subtotal?: number | null;
          tax?: number | null;
          total_amount: number;
          updated_at?: string | null;
        };
        Update: {
          created_at?: string | null;
          currency?: string | null;
          exchange_rate?: number | null;
          extra?: Json | null;
          id?: string;
          payer_id?: string | null;
          payment_method_details?: Json | null;
          payment_method_type?: string | null;
          platform_fee?: number | null;
          purpose?: string;
          receiver_id?: string | null;
          reference_id?: string | null;
          reference_type?: string | null;
          screenshot_uploaded_at?: string | null;
          screenshot_url?: string | null;
          screenshot_verified?: boolean | null;
          status?: string;
          subtotal?: number | null;
          tax?: number | null;
          total_amount?: number;
          updated_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "payments_payer_id_fkey";
            columns: ["payer_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payments_receiver_id_fkey";
            columns: ["receiver_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      pending_invites: {
        Row: {
          accepted_at: string | null;
          created_at: string | null;
          email: string;
          expires_at: string | null;
          extra: Json | null;
          id: string;
          invited_by: string | null;
          org_type: string;
          parent_org_id: string | null;
          status: string;
          token: string;
        };
        ComputedFields: never;
        Insert: {
          accepted_at?: string | null;
          created_at?: string | null;
          email: string;
          expires_at?: string | null;
          extra?: Json | null;
          id?: string;
          invited_by?: string | null;
          org_type: string;
          parent_org_id?: string | null;
          status?: string;
          token: string;
        };
        Update: {
          accepted_at?: string | null;
          created_at?: string | null;
          email?: string;
          expires_at?: string | null;
          extra?: Json | null;
          id?: string;
          invited_by?: string | null;
          org_type?: string;
          parent_org_id?: string | null;
          status?: string;
          token?: string;
        };
        Relationships: [
          {
            foreignKeyName: "pending_invites_invited_by_fkey";
            columns: ["invited_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pending_invites_parent_org_id_fkey";
            columns: ["parent_org_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      plan_changes: {
        Row: {
          changed_by: string | null;
          created_at: string | null;
          from_plan: string | null;
          id: string;
          organizer_id: string;
          reason: string | null;
          to_plan: string;
          vendor_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          changed_by?: string | null;
          created_at?: string | null;
          from_plan?: string | null;
          id?: string;
          organizer_id: string;
          reason?: string | null;
          to_plan: string;
          vendor_id?: string | null;
        };
        Update: {
          changed_by?: string | null;
          created_at?: string | null;
          from_plan?: string | null;
          id?: string;
          organizer_id?: string;
          reason?: string | null;
          to_plan?: string;
          vendor_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "plan_changes_changed_by_fkey";
            columns: ["changed_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "plan_changes_organizer_id_fkey";
            columns: ["organizer_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "plan_changes_vendor_id_fkey";
            columns: ["vendor_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      plan_email_limits: {
        Row: {
          daily_cap: number;
          max_per_send: number;
          monthly_cap: number;
          plan_key: string;
        };
        ComputedFields: never;
        Insert: {
          daily_cap: number;
          max_per_send?: number;
          monthly_cap: number;
          plan_key: string;
        };
        Update: {
          daily_cap?: number;
          max_per_send?: number;
          monthly_cap?: number;
          plan_key?: string;
        };
        Relationships: [
          {
            foreignKeyName: "plan_email_limits_plan_key_fkey";
            columns: ["plan_key"];
            isOneToOne: true;
            referencedRelation: "subscription_plans";
            referencedColumns: ["key"];
          },
        ];
      };
      plan_limits: {
        Row: {
          max_active_events: number | null;
          max_attendees_per_event: number | null;
          plan_key: string;
          staff_seats: number | null;
          storage_mb: number | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          max_active_events?: number | null;
          max_attendees_per_event?: number | null;
          plan_key: string;
          staff_seats?: number | null;
          storage_mb?: number | null;
          updated_at?: string;
        };
        Update: {
          max_active_events?: number | null;
          max_attendees_per_event?: number | null;
          plan_key?: string;
          staff_seats?: number | null;
          storage_mb?: number | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "plan_limits_plan_key_fkey";
            columns: ["plan_key"];
            isOneToOne: true;
            referencedRelation: "subscription_plans";
            referencedColumns: ["key"];
          },
        ];
      };
      platform_alerts: {
        Row: {
          body: string | null;
          created_at: string;
          href: string | null;
          id: string;
          kind: string;
          read_at: string | null;
          target_user_id: string | null;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          body?: string | null;
          created_at?: string;
          href?: string | null;
          id?: string;
          kind: string;
          read_at?: string | null;
          target_user_id?: string | null;
          title: string;
        };
        Update: {
          body?: string | null;
          created_at?: string;
          href?: string | null;
          id?: string;
          kind?: string;
          read_at?: string | null;
          target_user_id?: string | null;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: "platform_alerts_target_user_id_fkey";
            columns: ["target_user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      platform_billing_settings: {
        Row: {
          account_number: string | null;
          account_title: string | null;
          bank_name: string | null;
          branch: string | null;
          currency: string;
          easypaisa: string | null;
          iban: string | null;
          id: number;
          instructions: string | null;
          jazzcash: string | null;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          account_number?: string | null;
          account_title?: string | null;
          bank_name?: string | null;
          branch?: string | null;
          currency?: string;
          easypaisa?: string | null;
          iban?: string | null;
          id?: number;
          instructions?: string | null;
          jazzcash?: string | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          account_number?: string | null;
          account_title?: string | null;
          bank_name?: string | null;
          branch?: string | null;
          currency?: string;
          easypaisa?: string | null;
          iban?: string | null;
          id?: number;
          instructions?: string | null;
          jazzcash?: string | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "platform_billing_settings_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      promo_codes: {
        Row: {
          active: boolean | null;
          code: string;
          discount_type: string | null;
          event_id: string;
          expires_at: string | null;
          extra: Json | null;
          id: string;
          per_email_limit: number | null;
          track_id: string | null;
          usage_count: number | null;
          usage_limit: number | null;
          value: number;
          visibility: string;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean | null;
          code: string;
          discount_type?: string | null;
          event_id: string;
          expires_at?: string | null;
          extra?: Json | null;
          id?: string;
          per_email_limit?: number | null;
          track_id?: string | null;
          usage_count?: number | null;
          usage_limit?: number | null;
          value: number;
          visibility?: string;
        };
        Update: {
          active?: boolean | null;
          code?: string;
          discount_type?: string | null;
          event_id?: string;
          expires_at?: string | null;
          extra?: Json | null;
          id?: string;
          per_email_limit?: number | null;
          track_id?: string | null;
          usage_count?: number | null;
          usage_limit?: number | null;
          value?: number;
          visibility?: string;
        };
        Relationships: [
          {
            foreignKeyName: "promo_codes_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "promo_codes_track_id_fkey";
            columns: ["track_id"];
            isOneToOne: false;
            referencedRelation: "hackathon_tracks";
            referencedColumns: ["id"];
          },
        ];
      };
      promo_redemptions: {
        Row: {
          created_at: string;
          discount_amount: number;
          group_id: string | null;
          id: string;
          promo_id: string;
          registration_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          discount_amount?: number;
          group_id?: string | null;
          id?: string;
          promo_id: string;
          registration_id?: string | null;
        };
        Update: {
          created_at?: string;
          discount_amount?: number;
          group_id?: string | null;
          id?: string;
          promo_id?: string;
          registration_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "promo_redemptions_group_id_fkey";
            columns: ["group_id"];
            isOneToOne: false;
            referencedRelation: "registration_groups";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "promo_redemptions_promo_id_fkey";
            columns: ["promo_id"];
            isOneToOne: false;
            referencedRelation: "promo_codes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "promo_redemptions_registration_id_fkey";
            columns: ["registration_id"];
            isOneToOne: false;
            referencedRelation: "registrations";
            referencedColumns: ["id"];
          },
        ];
      };
      quotation_templates: {
        Row: {
          body_html: string;
          created_at: string;
          id: string;
          is_default: boolean;
          name: string;
          updated_at: string;
          vendor_id: string;
        };
        ComputedFields: never;
        Insert: {
          body_html?: string;
          created_at?: string;
          id?: string;
          is_default?: boolean;
          name: string;
          updated_at?: string;
          vendor_id: string;
        };
        Update: {
          body_html?: string;
          created_at?: string;
          id?: string;
          is_default?: boolean;
          name?: string;
          updated_at?: string;
          vendor_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "quotation_templates_vendor_id_fkey";
            columns: ["vendor_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      recruitment_forms: {
        Row: {
          created_at: string | null;
          extra: Json | null;
          fields: NonNullable<Json>;
          id: string;
          is_open: boolean | null;
          position_id: string | null;
          public_token: string;
          team_id: string;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string | null;
          extra?: Json | null;
          fields?: NonNullable<Json>;
          id?: string;
          is_open?: boolean | null;
          position_id?: string | null;
          public_token: string;
          team_id: string;
          title: string;
        };
        Update: {
          created_at?: string | null;
          extra?: Json | null;
          fields?: NonNullable<Json>;
          id?: string;
          is_open?: boolean | null;
          position_id?: string | null;
          public_token?: string;
          team_id?: string;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: "recruitment_forms_position_id_fkey";
            columns: ["position_id"];
            isOneToOne: false;
            referencedRelation: "team_positions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "recruitment_forms_team_id_fkey";
            columns: ["team_id"];
            isOneToOne: false;
            referencedRelation: "teams";
            referencedColumns: ["id"];
          },
        ];
      };
      registration_group_members: {
        Row: {
          created_at: string;
          event_id: string;
          group_id: string;
          registration_id: string;
          role: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          event_id: string;
          group_id: string;
          registration_id: string;
          role?: string;
        };
        Update: {
          created_at?: string;
          event_id?: string;
          group_id?: string;
          registration_id?: string;
          role?: string;
        };
        Relationships: [
          {
            foreignKeyName: "registration_group_members_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "registration_group_members_group_id_fkey";
            columns: ["group_id"];
            isOneToOne: false;
            referencedRelation: "registration_groups";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "registration_group_members_registration_id_fkey";
            columns: ["registration_id"];
            isOneToOne: true;
            referencedRelation: "registrations";
            referencedColumns: ["id"];
          },
        ];
      };
      registration_groups: {
        Row: {
          created_at: string;
          event_id: string;
          extra: NonNullable<Json>;
          group_name: string;
          id: string;
          lead_registration_id: string | null;
          payment_proof_path: string | null;
          payment_status: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          event_id: string;
          extra?: NonNullable<Json>;
          group_name: string;
          id?: string;
          lead_registration_id?: string | null;
          payment_proof_path?: string | null;
          payment_status?: string | null;
        };
        Update: {
          created_at?: string;
          event_id?: string;
          extra?: NonNullable<Json>;
          group_name?: string;
          id?: string;
          lead_registration_id?: string | null;
          payment_proof_path?: string | null;
          payment_status?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "registration_groups_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "registration_groups_lead_registration_id_fkey";
            columns: ["lead_registration_id"];
            isOneToOne: false;
            referencedRelation: "registrations";
            referencedColumns: ["id"];
          },
        ];
      };
      registrations: {
        Row: {
          amount_paid: number | null;
          attendee_email: string;
          attendee_name: string;
          attendee_phone: string | null;
          cancelled_at: string | null;
          certificate_id: string | null;
          certificate_issued: boolean | null;
          check_in_method: string | null;
          check_in_time: string | null;
          checked_in: boolean | null;
          checked_in_by: string | null;
          communications: Json | null;
          created_at: string | null;
          custom_responses: Json | null;
          event_id: string;
          extra: Json | null;
          feedback_submitted: boolean | null;
          final_price: number | null;
          group_id: string | null;
          hackathon_access_code_hash: string | null;
          id: string;
          invite_id: string | null;
          is_test: boolean;
          organizer_id: string | null;
          payment_proof_path: string | null;
          payment_status: string | null;
          proof_checksum: string | null;
          transaction_ref: string | null;
          payment_due_at: string | null;
          claim_due_at: string | null;
          pricing_tier: string | null;
          promo_code_used: string | null;
          qr_code_data: string | null;
          qr_code_image_url: string | null;
          rating: number | null;
          registration_source: string | null;
          review_id: string | null;
          short_code: string;
          status: string;
          status_history: Json | null;
          ticket_tier_id: string | null;
          tier: string | null;
          updated_at: string | null;
          user_id: string | null;
          waitlist_position: number | null;
        };
        ComputedFields: never;
        Insert: {
          amount_paid?: number | null;
          attendee_email: string;
          attendee_name: string;
          attendee_phone?: string | null;
          cancelled_at?: string | null;
          certificate_id?: string | null;
          certificate_issued?: boolean | null;
          check_in_method?: string | null;
          check_in_time?: string | null;
          checked_in?: boolean | null;
          checked_in_by?: string | null;
          communications?: Json | null;
          created_at?: string | null;
          custom_responses?: Json | null;
          event_id: string;
          extra?: Json | null;
          feedback_submitted?: boolean | null;
          final_price?: number | null;
          group_id?: string | null;
          hackathon_access_code_hash?: string | null;
          id?: string;
          invite_id?: string | null;
          is_test?: boolean;
          organizer_id?: string | null;
          payment_proof_path?: string | null;
          payment_status?: string | null;
          proof_checksum?: string | null;
          transaction_ref?: string | null;
          payment_due_at?: string | null;
          claim_due_at?: string | null;
          pricing_tier?: string | null;
          promo_code_used?: string | null;
          qr_code_data?: string | null;
          qr_code_image_url?: string | null;
          rating?: number | null;
          registration_source?: string | null;
          review_id?: string | null;
          short_code: string;
          status?: string;
          status_history?: Json | null;
          ticket_tier_id?: string | null;
          tier?: string | null;
          updated_at?: string | null;
          user_id?: string | null;
          waitlist_position?: number | null;
        };
        Update: {
          amount_paid?: number | null;
          attendee_email?: string;
          attendee_name?: string;
          attendee_phone?: string | null;
          cancelled_at?: string | null;
          certificate_id?: string | null;
          certificate_issued?: boolean | null;
          check_in_method?: string | null;
          check_in_time?: string | null;
          checked_in?: boolean | null;
          checked_in_by?: string | null;
          communications?: Json | null;
          created_at?: string | null;
          custom_responses?: Json | null;
          event_id?: string;
          extra?: Json | null;
          feedback_submitted?: boolean | null;
          final_price?: number | null;
          group_id?: string | null;
          hackathon_access_code_hash?: string | null;
          id?: string;
          invite_id?: string | null;
          is_test?: boolean;
          organizer_id?: string | null;
          payment_proof_path?: string | null;
          payment_status?: string | null;
          proof_checksum?: string | null;
          transaction_ref?: string | null;
          payment_due_at?: string | null;
          claim_due_at?: string | null;
          pricing_tier?: string | null;
          promo_code_used?: string | null;
          qr_code_data?: string | null;
          qr_code_image_url?: string | null;
          rating?: number | null;
          registration_source?: string | null;
          review_id?: string | null;
          short_code?: string;
          status?: string;
          status_history?: Json | null;
          ticket_tier_id?: string | null;
          tier?: string | null;
          updated_at?: string | null;
          user_id?: string | null;
          waitlist_position?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "registrations_certificate_fk";
            columns: ["certificate_id"];
            isOneToOne: false;
            referencedRelation: "certificates";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "registrations_checked_in_by_fkey";
            columns: ["checked_in_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "registrations_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "registrations_group_id_fkey";
            columns: ["group_id"];
            isOneToOne: false;
            referencedRelation: "registration_groups";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "registrations_invite_fk";
            columns: ["invite_id"];
            isOneToOne: false;
            referencedRelation: "event_invites";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "registrations_ticket_tier_id_fkey";
            columns: ["ticket_tier_id"];
            isOneToOne: false;
            referencedRelation: "ticket_tiers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "registrations_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      reviews: {
        Row: {
          attended_event: boolean | null;
          booking_id: string | null;
          comment: string | null;
          created_at: string | null;
          event_id: string | null;
          extra: Json | null;
          helpful_count: number | null;
          helpful_user_ids: string[] | null;
          id: string;
          rating: number;
          registration_id: string | null;
          reviewer_id: string;
          reviewer_type: string | null;
          tags: string[] | null;
          target_id: string;
          target_type: string;
          title: string | null;
          updated_at: string | null;
          used_service: boolean | null;
          verified_purchase: boolean | null;
          visibility: string | null;
        };
        ComputedFields: never;
        Insert: {
          attended_event?: boolean | null;
          booking_id?: string | null;
          comment?: string | null;
          created_at?: string | null;
          event_id?: string | null;
          extra?: Json | null;
          helpful_count?: number | null;
          helpful_user_ids?: string[] | null;
          id?: string;
          rating: number;
          registration_id?: string | null;
          reviewer_id: string;
          reviewer_type?: string | null;
          tags?: string[] | null;
          target_id: string;
          target_type: string;
          title?: string | null;
          updated_at?: string | null;
          used_service?: boolean | null;
          verified_purchase?: boolean | null;
          visibility?: string | null;
        };
        Update: {
          attended_event?: boolean | null;
          booking_id?: string | null;
          comment?: string | null;
          created_at?: string | null;
          event_id?: string | null;
          extra?: Json | null;
          helpful_count?: number | null;
          helpful_user_ids?: string[] | null;
          id?: string;
          rating?: number;
          registration_id?: string | null;
          reviewer_id?: string;
          reviewer_type?: string | null;
          tags?: string[] | null;
          target_id?: string;
          target_type?: string;
          title?: string | null;
          updated_at?: string | null;
          used_service?: boolean | null;
          verified_purchase?: boolean | null;
          visibility?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "reviews_registration_id_fkey";
            columns: ["registration_id"];
            isOneToOne: false;
            referencedRelation: "registrations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reviews_reviewer_id_fkey";
            columns: ["reviewer_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      sender_preferences: {
        Row: {
          connection_id: string;
          event_id: string | null;
          id: string;
          owner_id: string;
          owner_type: string;
        };
        ComputedFields: never;
        Insert: {
          connection_id: string;
          event_id?: string | null;
          id?: string;
          owner_id: string;
          owner_type: string;
        };
        Update: {
          connection_id?: string;
          event_id?: string | null;
          id?: string;
          owner_id?: string;
          owner_type?: string;
        };
        Relationships: [
          {
            foreignKeyName: "sender_preferences_connection_id_fkey";
            columns: ["connection_id"];
            isOneToOne: false;
            referencedRelation: "integration_connections";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "sender_preferences_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
        ];
      };
      sheet_syncs: {
        Row: {
          connection_id: string;
          created_at: string;
          created_by: string | null;
          event_id: string;
          id: string;
          keep_in_sync: boolean;
          kind: string;
          last_error: string | null;
          last_synced_at: string | null;
          linked_file_id: string | null;
          row_fingerprint: string | null;
          sheet_title: string;
          spreadsheet_id: string;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          connection_id: string;
          created_at?: string;
          created_by?: string | null;
          event_id: string;
          id?: string;
          keep_in_sync?: boolean;
          kind: string;
          last_error?: string | null;
          last_synced_at?: string | null;
          linked_file_id?: string | null;
          row_fingerprint?: string | null;
          sheet_title?: string;
          spreadsheet_id: string;
          status?: string;
        };
        Update: {
          connection_id?: string;
          created_at?: string;
          created_by?: string | null;
          event_id?: string;
          id?: string;
          keep_in_sync?: boolean;
          kind?: string;
          last_error?: string | null;
          last_synced_at?: string | null;
          linked_file_id?: string | null;
          row_fingerprint?: string | null;
          sheet_title?: string;
          spreadsheet_id?: string;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "sheet_syncs_connection_id_fkey";
            columns: ["connection_id"];
            isOneToOne: false;
            referencedRelation: "integration_connections";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "sheet_syncs_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "sheet_syncs_linked_file_id_fkey";
            columns: ["linked_file_id"];
            isOneToOne: false;
            referencedRelation: "linked_files";
            referencedColumns: ["id"];
          },
        ];
      };
      site_blocks: {
        Row: {
          draft: NonNullable<Json>;
          id: string;
          page_id: string;
          published: Json | null;
          sort: number;
          type: string;
          updated_at: string;
          visible: boolean;
        };
        ComputedFields: never;
        Insert: {
          draft?: NonNullable<Json>;
          id?: string;
          page_id: string;
          published?: Json | null;
          sort?: number;
          type: string;
          updated_at?: string;
          visible?: boolean;
        };
        Update: {
          draft?: NonNullable<Json>;
          id?: string;
          page_id?: string;
          published?: Json | null;
          sort?: number;
          type?: string;
          updated_at?: string;
          visible?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "site_blocks_page_id_fkey";
            columns: ["page_id"];
            isOneToOne: false;
            referencedRelation: "site_pages";
            referencedColumns: ["id"];
          },
        ];
      };
      site_faqs: {
        Row: {
          answer_md: string;
          id: string;
          question: string;
          scope: string;
          sort: number;
          visible: boolean;
        };
        ComputedFields: never;
        Insert: {
          answer_md?: string;
          id?: string;
          question: string;
          scope?: string;
          sort?: number;
          visible?: boolean;
        };
        Update: {
          answer_md?: string;
          id?: string;
          question?: string;
          scope?: string;
          sort?: number;
          visible?: boolean;
        };
        Relationships: [];
      };
      site_media: {
        Row: {
          alt: string;
          created_at: string;
          height: number | null;
          id: string;
          mime: string | null;
          path: string;
          size: number | null;
          tags: string[];
          uploaded_by: string | null;
          width: number | null;
        };
        ComputedFields: never;
        Insert: {
          alt?: string;
          created_at?: string;
          height?: number | null;
          id?: string;
          mime?: string | null;
          path: string;
          size?: number | null;
          tags?: string[];
          uploaded_by?: string | null;
          width?: number | null;
        };
        Update: {
          alt?: string;
          created_at?: string;
          height?: number | null;
          id?: string;
          mime?: string | null;
          path?: string;
          size?: number | null;
          tags?: string[];
          uploaded_by?: string | null;
          width?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "site_media_uploaded_by_fkey";
            columns: ["uploaded_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      site_pages: {
        Row: {
          id: string;
          published_at: string | null;
          seo: NonNullable<Json>;
          slug: string;
          status: string;
          title: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          published_at?: string | null;
          seo?: NonNullable<Json>;
          slug: string;
          status?: string;
          title: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          id?: string;
          published_at?: string | null;
          seo?: NonNullable<Json>;
          slug?: string;
          status?: string;
          title?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "site_pages_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      site_partners: {
        Row: {
          category: string | null;
          consent_at: string | null;
          consent_source: string | null;
          consent_status: string;
          description: string | null;
          featured: boolean;
          id: string;
          logo_media_id: string | null;
          name: string;
          organizer_id: string | null;
          sort: number;
          url: string | null;
          visible: boolean;
        };
        ComputedFields: never;
        Insert: {
          category?: string | null;
          consent_at?: string | null;
          consent_source?: string | null;
          consent_status?: string;
          description?: string | null;
          featured?: boolean;
          id?: string;
          logo_media_id?: string | null;
          name: string;
          organizer_id?: string | null;
          sort?: number;
          url?: string | null;
          visible?: boolean;
        };
        Update: {
          category?: string | null;
          consent_at?: string | null;
          consent_source?: string | null;
          consent_status?: string;
          description?: string | null;
          featured?: boolean;
          id?: string;
          logo_media_id?: string | null;
          name?: string;
          organizer_id?: string | null;
          sort?: number;
          url?: string | null;
          visible?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "site_partners_logo_media_id_fkey";
            columns: ["logo_media_id"];
            isOneToOne: false;
            referencedRelation: "site_media";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "site_partners_organizer_id_fkey";
            columns: ["organizer_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      site_revisions: {
        Row: {
          created_at: string;
          created_by: string | null;
          entity_id: string;
          entity_type: string;
          id: string;
          snapshot: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          entity_id: string;
          entity_type: string;
          id?: string;
          snapshot?: NonNullable<Json>;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          entity_id?: string;
          entity_type?: string;
          id?: string;
          snapshot?: NonNullable<Json>;
        };
        Relationships: [
          {
            foreignKeyName: "site_revisions_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      site_settings: {
        Row: {
          key: string;
          updated_at: string;
          updated_by: string | null;
          value: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          key: string;
          updated_at?: string;
          updated_by?: string | null;
          value?: NonNullable<Json>;
        };
        Update: {
          key?: string;
          updated_at?: string;
          updated_by?: string | null;
          value?: NonNullable<Json>;
        };
        Relationships: [
          {
            foreignKeyName: "site_settings_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      site_stats_settings: {
        Row: {
          format: string;
          key: string;
          label: string;
          min_threshold: number;
          visible: boolean;
        };
        ComputedFields: never;
        Insert: {
          format?: string;
          key: string;
          label: string;
          min_threshold?: number;
          visible?: boolean;
        };
        Update: {
          format?: string;
          key?: string;
          label?: string;
          min_threshold?: number;
          visible?: boolean;
        };
        Relationships: [];
      };
      site_testimonials: {
        Row: {
          avatar_media_id: string | null;
          consent_confirmed: boolean;
          id: string;
          name: string;
          organization: string | null;
          quote: string;
          role: string | null;
          sort: number;
          visible: boolean;
        };
        ComputedFields: never;
        Insert: {
          avatar_media_id?: string | null;
          consent_confirmed?: boolean;
          id?: string;
          name: string;
          organization?: string | null;
          quote: string;
          role?: string | null;
          sort?: number;
          visible?: boolean;
        };
        Update: {
          avatar_media_id?: string | null;
          consent_confirmed?: boolean;
          id?: string;
          name?: string;
          organization?: string | null;
          quote?: string;
          role?: string | null;
          sort?: number;
          visible?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "site_testimonials_avatar_media_id_fkey";
            columns: ["avatar_media_id"];
            isOneToOne: false;
            referencedRelation: "site_media";
            referencedColumns: ["id"];
          },
        ];
      };
      stored_files: {
        Row: {
          category: string;
          checksum: string;
          connection_id: string | null;
          entity_id: string;
          entity_type: string;
          event_id: string | null;
          expires_at: string | null;
          extra: NonNullable<Json>;
          id: string;
          mime: string;
          name: string;
          needs_promote: boolean;
          organizer_id: string | null;
          promoted_at: string | null;
          provider: string;
          provider_file_id: string;
          size: number;
          uploaded_at: string;
        };
        ComputedFields: never;
        Insert: {
          category: string;
          checksum?: string;
          connection_id?: string | null;
          entity_id?: string;
          entity_type?: string;
          event_id?: string | null;
          expires_at?: string | null;
          extra?: NonNullable<Json>;
          id?: string;
          mime?: string;
          name: string;
          needs_promote?: boolean;
          organizer_id?: string | null;
          promoted_at?: string | null;
          provider: string;
          provider_file_id: string;
          size?: number;
          uploaded_at?: string;
        };
        Update: {
          category?: string;
          checksum?: string;
          connection_id?: string | null;
          entity_id?: string;
          entity_type?: string;
          event_id?: string | null;
          expires_at?: string | null;
          extra?: NonNullable<Json>;
          id?: string;
          mime?: string;
          name?: string;
          needs_promote?: boolean;
          organizer_id?: string | null;
          promoted_at?: string | null;
          provider?: string;
          provider_file_id?: string;
          size?: number;
          uploaded_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "stored_files_connection_id_fkey";
            columns: ["connection_id"];
            isOneToOne: false;
            referencedRelation: "integration_connections";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stored_files_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stored_files_organizer_id_fkey";
            columns: ["organizer_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      subscription_plans: {
        Row: {
          audience: string;
          badge_text: string | null;
          billing_note: string | null;
          created_at: string | null;
          cta_href: string | null;
          cta_label: string | null;
          currency: string;
          description: string | null;
          email_daily_cap: number | null;
          email_monthly_cap: number | null;
          highlight_features: string[];
          id: string;
          included_modules: string[] | null;
          is_active: boolean;
          is_public: boolean;
          is_recommended: boolean;
          is_test: boolean;
          key: string;
          name: string;
          billing_kind: string;
          price_from: boolean;
          price_once: number | null;
          price_monthly: number | null;
          price_yearly: number | null;
          sort_order: number;
          tagline: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          audience?: string;
          badge_text?: string | null;
          billing_note?: string | null;
          created_at?: string | null;
          cta_href?: string | null;
          cta_label?: string | null;
          currency?: string;
          description?: string | null;
          email_daily_cap?: number | null;
          email_monthly_cap?: number | null;
          highlight_features?: string[];
          id?: string;
          included_modules?: string[] | null;
          is_active?: boolean;
          is_public?: boolean;
          is_recommended?: boolean;
          is_test?: boolean;
          key: string;
          name: string;
          billing_kind?: string;
          price_from?: boolean;
          price_once?: number | null;
          price_monthly?: number | null;
          price_yearly?: number | null;
          sort_order?: number;
          tagline?: string | null;
          updated_at?: string;
        };
        Update: {
          audience?: string;
          badge_text?: string | null;
          billing_note?: string | null;
          created_at?: string | null;
          cta_href?: string | null;
          cta_label?: string | null;
          currency?: string;
          description?: string | null;
          email_daily_cap?: number | null;
          email_monthly_cap?: number | null;
          highlight_features?: string[];
          id?: string;
          included_modules?: string[] | null;
          is_active?: boolean;
          is_public?: boolean;
          is_recommended?: boolean;
          is_test?: boolean;
          key?: string;
          name?: string;
          billing_kind?: string;
          price_from?: boolean;
          price_once?: number | null;
          price_monthly?: number | null;
          price_yearly?: number | null;
          sort_order?: number;
          tagline?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      support_ticket_attachments: {
        Row: {
          bytes: number;
          created_at: string;
          filename: string;
          id: string;
          message_id: string;
          mime: string;
          storage_path: string;
        };
        ComputedFields: never;
        Insert: {
          bytes?: number;
          created_at?: string;
          filename?: string;
          id?: string;
          message_id: string;
          mime?: string;
          storage_path: string;
        };
        Update: {
          bytes?: number;
          created_at?: string;
          filename?: string;
          id?: string;
          message_id?: string;
          mime?: string;
          storage_path?: string;
        };
        Relationships: [
          {
            foreignKeyName: "support_ticket_attachments_message_id_fkey";
            columns: ["message_id"];
            isOneToOne: false;
            referencedRelation: "support_ticket_messages";
            referencedColumns: ["id"];
          },
        ];
      };
      support_ticket_messages: {
        Row: {
          author_user_id: string | null;
          body: string;
          created_at: string;
          id: string;
          ticket_id: string;
        };
        ComputedFields: never;
        Insert: {
          author_user_id?: string | null;
          body: string;
          created_at?: string;
          id?: string;
          ticket_id: string;
        };
        Update: {
          author_user_id?: string | null;
          body?: string;
          created_at?: string;
          id?: string;
          ticket_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "support_ticket_messages_author_user_id_fkey";
            columns: ["author_user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "support_ticket_messages_ticket_id_fkey";
            columns: ["ticket_id"];
            isOneToOne: false;
            referencedRelation: "support_tickets";
            referencedColumns: ["id"];
          },
        ];
      };
      support_tickets: {
        Row: {
          admin_note: string | null;
          body: string;
          created_at: string | null;
          extra: Json | null;
          from_email: string | null;
          from_role: string | null;
          from_user_id: string | null;
          id: string;
          status: string | null;
          subject: string;
          updated_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          admin_note?: string | null;
          body: string;
          created_at?: string | null;
          extra?: Json | null;
          from_email?: string | null;
          from_role?: string | null;
          from_user_id?: string | null;
          id?: string;
          status?: string | null;
          subject: string;
          updated_at?: string | null;
        };
        Update: {
          admin_note?: string | null;
          body?: string;
          created_at?: string | null;
          extra?: Json | null;
          from_email?: string | null;
          from_role?: string | null;
          from_user_id?: string | null;
          id?: string;
          status?: string | null;
          subject?: string;
          updated_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "support_tickets_from_user_id_fkey";
            columns: ["from_user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      team_activity_pings: {
        Row: {
          created_at: string;
          event_id: string;
          id: string;
          registration_id: string | null;
          team_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          event_id: string;
          id?: string;
          registration_id?: string | null;
          team_id: string;
        };
        Update: {
          created_at?: string;
          event_id?: string;
          id?: string;
          registration_id?: string | null;
          team_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "team_activity_pings_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "team_activity_pings_team_id_fkey";
            columns: ["team_id"];
            isOneToOne: false;
            referencedRelation: "hackathon_teams";
            referencedColumns: ["id"];
          },
        ];
      };
      team_integrity_events: {
        Row: {
          created_at: string;
          event_id: string;
          event_type: string;
          flagged: boolean;
          id: string;
          registration_id: string | null;
          team_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          event_id: string;
          event_type: string;
          flagged?: boolean;
          id?: string;
          registration_id?: string | null;
          team_id: string;
        };
        Update: {
          created_at?: string;
          event_id?: string;
          event_type?: string;
          flagged?: boolean;
          id?: string;
          registration_id?: string | null;
          team_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "team_integrity_events_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "team_integrity_events_team_id_fkey";
            columns: ["team_id"];
            isOneToOne: false;
            referencedRelation: "hackathon_teams";
            referencedColumns: ["id"];
          },
        ];
      };
      team_members: {
        Row: {
          display_name: string | null;
          email: string | null;
          extra: Json | null;
          id: string;
          joined_at: string | null;
          phone: string | null;
          position_id: string | null;
          role: string | null;
          source: string;
          team_id: string;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          display_name?: string | null;
          email?: string | null;
          extra?: Json | null;
          id?: string;
          joined_at?: string | null;
          phone?: string | null;
          position_id?: string | null;
          role?: string | null;
          source?: string;
          team_id: string;
          user_id?: string | null;
        };
        Update: {
          display_name?: string | null;
          email?: string | null;
          extra?: Json | null;
          id?: string;
          joined_at?: string | null;
          phone?: string | null;
          position_id?: string | null;
          role?: string | null;
          source?: string;
          team_id?: string;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "team_members_position_id_fkey";
            columns: ["position_id"];
            isOneToOne: false;
            referencedRelation: "team_positions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "team_members_team_id_fkey";
            columns: ["team_id"];
            isOneToOne: false;
            referencedRelation: "teams";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "team_members_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      team_positions: {
        Row: {
          extra: Json | null;
          id: string;
          permissions: string[] | null;
          team_id: string;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          extra?: Json | null;
          id?: string;
          permissions?: string[] | null;
          team_id: string;
          title: string;
        };
        Update: {
          extra?: Json | null;
          id?: string;
          permissions?: string[] | null;
          team_id?: string;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: "team_positions_team_id_fkey";
            columns: ["team_id"];
            isOneToOne: false;
            referencedRelation: "teams";
            referencedColumns: ["id"];
          },
        ];
      };
      teams: {
        Row: {
          context_type: string;
          created_at: string | null;
          created_by: string | null;
          event_id: string | null;
          extra: Json | null;
          id: string;
          join_code: string | null;
          name: string;
          org_id: string | null;
          organizer_id: string | null;
          tenure_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          context_type: string;
          created_at?: string | null;
          created_by?: string | null;
          event_id?: string | null;
          extra?: Json | null;
          id?: string;
          join_code?: string | null;
          name: string;
          org_id?: string | null;
          organizer_id?: string | null;
          tenure_id?: string | null;
        };
        Update: {
          context_type?: string;
          created_at?: string | null;
          created_by?: string | null;
          event_id?: string | null;
          extra?: Json | null;
          id?: string;
          join_code?: string | null;
          name?: string;
          org_id?: string | null;
          organizer_id?: string | null;
          tenure_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "teams_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "teams_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "teams_org_id_fkey";
            columns: ["org_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "teams_organizer_id_fkey";
            columns: ["organizer_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "teams_tenure_id_fkey";
            columns: ["tenure_id"];
            isOneToOne: false;
            referencedRelation: "org_tenures";
            referencedColumns: ["id"];
          },
        ];
      };
      tenant_modules: {
        Row: {
          activated_at: string | null;
          billing_period: string | null;
          currency: string | null;
          current_period_end: string | null;
          grace_until: string | null;
          id: string;
          installed_at: string;
          installed_by: string | null;
          module_key: string;
          notes: string | null;
          org_id: string | null;
          removed_at: string | null;
          source: string;
          status: string;
          updated_at: string;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          activated_at?: string | null;
          billing_period?: string | null;
          currency?: string | null;
          current_period_end?: string | null;
          grace_until?: string | null;
          id?: string;
          installed_at?: string;
          installed_by?: string | null;
          module_key: string;
          notes?: string | null;
          org_id?: string | null;
          removed_at?: string | null;
          source?: string;
          status?: string;
          updated_at?: string;
          user_id?: string | null;
        };
        Update: {
          activated_at?: string | null;
          billing_period?: string | null;
          currency?: string | null;
          current_period_end?: string | null;
          grace_until?: string | null;
          id?: string;
          installed_at?: string;
          installed_by?: string | null;
          module_key?: string;
          notes?: string | null;
          org_id?: string | null;
          removed_at?: string | null;
          source?: string;
          status?: string;
          updated_at?: string;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "tenant_modules_installed_by_fkey";
            columns: ["installed_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tenant_modules_module_key_fkey";
            columns: ["module_key"];
            isOneToOne: false;
            referencedRelation: "modules";
            referencedColumns: ["key"];
          },
          {
            foreignKeyName: "tenant_modules_org_id_fkey";
            columns: ["org_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tenant_modules_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      ticket_tiers: {
        Row: {
          active: boolean;
          available_from: string | null;
          available_until: string | null;
          created_at: string | null;
          description: string | null;
          event_id: string;
          extra: Json | null;
          group_discount_enabled: boolean | null;
          group_discount_pct: number | null;
          group_min_size: number | null;
          id: string;
          is_early_bird: boolean | null;
          name: string;
          price: number | null;
          seats_available: number | null;
          seats_sold: number | null;
          student_discount_enabled: boolean | null;
          student_discount_pct: number | null;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          available_from?: string | null;
          available_until?: string | null;
          created_at?: string | null;
          description?: string | null;
          event_id: string;
          extra?: Json | null;
          group_discount_enabled?: boolean | null;
          group_discount_pct?: number | null;
          group_min_size?: number | null;
          id?: string;
          is_early_bird?: boolean | null;
          name: string;
          price?: number | null;
          seats_available?: number | null;
          seats_sold?: number | null;
          student_discount_enabled?: boolean | null;
          student_discount_pct?: number | null;
        };
        Update: {
          active?: boolean;
          available_from?: string | null;
          available_until?: string | null;
          created_at?: string | null;
          description?: string | null;
          event_id?: string;
          extra?: Json | null;
          group_discount_enabled?: boolean | null;
          group_discount_pct?: number | null;
          group_min_size?: number | null;
          id?: string;
          is_early_bird?: boolean | null;
          name?: string;
          price?: number | null;
          seats_available?: number | null;
          seats_sold?: number | null;
          student_discount_enabled?: boolean | null;
          student_discount_pct?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "ticket_tiers_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
        ];
      };
      user_badges: {
        Row: {
          badge_tier_id: string;
          earned_at: string | null;
          id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          badge_tier_id: string;
          earned_at?: string | null;
          id?: string;
          user_id: string;
        };
        Update: {
          badge_tier_id?: string;
          earned_at?: string | null;
          id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "user_badges_badge_tier_id_fkey";
            columns: ["badge_tier_id"];
            isOneToOne: false;
            referencedRelation: "badge_tiers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "user_badges_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      user_consents: {
        Row: {
          accepted_at: string;
          context: string | null;
          document_slug: string;
          email_hash: string;
          id: string;
          ip_hash: string | null;
          user_id: string | null;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          accepted_at?: string;
          context?: string | null;
          document_slug: string;
          email_hash: string;
          id?: string;
          ip_hash?: string | null;
          user_id?: string | null;
          version: number;
        };
        Update: {
          accepted_at?: string;
          context?: string | null;
          document_slug?: string;
          email_hash?: string;
          id?: string;
          ip_hash?: string | null;
          user_id?: string | null;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "user_consents_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      topup_products: {
        Row: {
          amount: number;
          is_active: boolean;
          kind: string;
          name: string;
          period: string;
          price_pkr: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          is_active?: boolean;
          kind: string;
          name: string;
          period: string;
          price_pkr: number;
          updated_at?: string;
        };
        Update: {
          amount?: number;
          is_active?: boolean;
          kind?: string;
          name?: string;
          period?: string;
          price_pkr?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      users: {
        Row: {
          account_status: string;
          admin_permissions: string[] | null;
          avatar_url: string | null;
          city: string | null;
          country: string | null;
          created_at: string | null;
          email: string;
          email_notifications: boolean | null;
          email_verified: boolean | null;
          email_verified_at: string | null;
          extra: Json | null;
          failed_login_attempts: number | null;
          full_name: string | null;
          gender: string | null;
          id: string;
          is_owner: boolean | null;
          is_test: boolean;
          language: string | null;
          last_active_at: string | null;
          last_login_at: string | null;
          login_count: number | null;
          mfa_enabled: boolean | null;
          must_reset_password: boolean | null;
          onboarding_status: string;
          pending_plan_key: string | null;
          phone_number: string | null;
          phone_verified: boolean | null;
          push_notifications: boolean | null;
          setup_complete: boolean | null;
          tenant_provisioned: boolean;
          theme: string | null;
          updated_at: string | null;
          user_type: string;
          welcome_email_sent_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          account_status?: string;
          admin_permissions?: string[] | null;
          avatar_url?: string | null;
          city?: string | null;
          country?: string | null;
          created_at?: string | null;
          email: string;
          email_notifications?: boolean | null;
          email_verified?: boolean | null;
          email_verified_at?: string | null;
          extra?: Json | null;
          failed_login_attempts?: number | null;
          full_name?: string | null;
          gender?: string | null;
          id: string;
          is_owner?: boolean | null;
          is_test?: boolean;
          language?: string | null;
          last_active_at?: string | null;
          last_login_at?: string | null;
          login_count?: number | null;
          mfa_enabled?: boolean | null;
          must_reset_password?: boolean | null;
          onboarding_status?: string;
          pending_plan_key?: string | null;
          phone_number?: string | null;
          phone_verified?: boolean | null;
          push_notifications?: boolean | null;
          setup_complete?: boolean | null;
          tenant_provisioned?: boolean;
          theme?: string | null;
          updated_at?: string | null;
          user_type: string;
          welcome_email_sent_at?: string | null;
        };
        Update: {
          account_status?: string;
          admin_permissions?: string[] | null;
          avatar_url?: string | null;
          city?: string | null;
          country?: string | null;
          created_at?: string | null;
          email?: string;
          email_notifications?: boolean | null;
          email_verified?: boolean | null;
          email_verified_at?: string | null;
          extra?: Json | null;
          failed_login_attempts?: number | null;
          full_name?: string | null;
          gender?: string | null;
          id?: string;
          is_owner?: boolean | null;
          is_test?: boolean;
          language?: string | null;
          last_active_at?: string | null;
          last_login_at?: string | null;
          login_count?: number | null;
          mfa_enabled?: boolean | null;
          must_reset_password?: boolean | null;
          onboarding_status?: string;
          pending_plan_key?: string | null;
          phone_number?: string | null;
          phone_verified?: boolean | null;
          push_notifications?: boolean | null;
          setup_complete?: boolean | null;
          tenant_provisioned?: boolean;
          theme?: string | null;
          updated_at?: string | null;
          user_type?: string;
          welcome_email_sent_at?: string | null;
        };
        Relationships: [];
      };
      vendor_profiles: {
        Row: {
          auto_accept_quotes: boolean | null;
          average_rating: number | null;
          avg_response_time: string | null;
          business_email: string | null;
          business_name: string;
          cancellation_rate: number | null;
          commission_rate: number | null;
          completed_bookings: number | null;
          cover_image_url: string | null;
          extra: Json | null;
          featured: boolean | null;
          is_test: boolean;
          is_verified: boolean | null;
          logo_url: string | null;
          org_id: string | null;
          plan_type: string;
          portfolio: Json | null;
          repeat_clients: number | null;
          service_categories: string[] | null;
          status: string | null;
          storage_bytes_used: number;
          total_bookings: number | null;
          total_revenue: number | null;
          total_reviews: number | null;
          updated_at: string | null;
          user_id: string;
          verification_method: string | null;
          verified_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          auto_accept_quotes?: boolean | null;
          average_rating?: number | null;
          avg_response_time?: string | null;
          business_email?: string | null;
          business_name: string;
          cancellation_rate?: number | null;
          commission_rate?: number | null;
          completed_bookings?: number | null;
          cover_image_url?: string | null;
          extra?: Json | null;
          featured?: boolean | null;
          is_test?: boolean;
          is_verified?: boolean | null;
          logo_url?: string | null;
          org_id?: string | null;
          plan_type?: string;
          portfolio?: Json | null;
          repeat_clients?: number | null;
          service_categories?: string[] | null;
          status?: string | null;
          storage_bytes_used?: number;
          total_bookings?: number | null;
          total_revenue?: number | null;
          total_reviews?: number | null;
          updated_at?: string | null;
          user_id: string;
          verification_method?: string | null;
          verified_at?: string | null;
        };
        Update: {
          auto_accept_quotes?: boolean | null;
          average_rating?: number | null;
          avg_response_time?: string | null;
          business_email?: string | null;
          business_name?: string;
          cancellation_rate?: number | null;
          commission_rate?: number | null;
          completed_bookings?: number | null;
          cover_image_url?: string | null;
          extra?: Json | null;
          featured?: boolean | null;
          is_test?: boolean;
          is_verified?: boolean | null;
          logo_url?: string | null;
          org_id?: string | null;
          plan_type?: string;
          portfolio?: Json | null;
          repeat_clients?: number | null;
          service_categories?: string[] | null;
          status?: string | null;
          storage_bytes_used?: number;
          total_bookings?: number | null;
          total_revenue?: number | null;
          total_reviews?: number | null;
          updated_at?: string | null;
          user_id?: string;
          verification_method?: string | null;
          verified_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "vendor_profiles_org_id_fkey";
            columns: ["org_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "vendor_profiles_plan_type_fkey";
            columns: ["plan_type"];
            isOneToOne: false;
            referencedRelation: "subscription_plans";
            referencedColumns: ["key"];
          },
          {
            foreignKeyName: "vendor_profiles_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      vendor_services: {
        Row: {
          category: string;
          created_at: string | null;
          description: string | null;
          extra: Json | null;
          id: string;
          images: string[] | null;
          inclusions: string[] | null;
          min_order: number | null;
          name: string;
          price: number | null;
          pricing_packages: Json | null;
          vendor_id: string;
          videos: string[] | null;
        };
        ComputedFields: never;
        Insert: {
          category: string;
          created_at?: string | null;
          description?: string | null;
          extra?: Json | null;
          id?: string;
          images?: string[] | null;
          inclusions?: string[] | null;
          min_order?: number | null;
          name: string;
          price?: number | null;
          pricing_packages?: Json | null;
          vendor_id: string;
          videos?: string[] | null;
        };
        Update: {
          category?: string;
          created_at?: string | null;
          description?: string | null;
          extra?: Json | null;
          id?: string;
          images?: string[] | null;
          inclusions?: string[] | null;
          min_order?: number | null;
          name?: string;
          price?: number | null;
          pricing_packages?: Json | null;
          vendor_id?: string;
          videos?: string[] | null;
        };
        Relationships: [
          {
            foreignKeyName: "vendor_services_vendor_id_fkey";
            columns: ["vendor_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      event_ledger_lines: {
        Row: {
          amount: number | null;
          booking_id: string | null;
          category: string | null;
          created_at: string | null;
          direction: string | null;
          event_id: string | null;
          external_vendor_id: string | null;
          line_id: string | null;
          manual_expense_id: string | null;
          source: string | null;
          source_path: string | null;
          sponsor_id: string | null;
          status: string | null;
          superseded: boolean | null;
          title: string | null;
        };
        ComputedFields: never;
        Relationships: [];
      };
      mv_event_registration_counts: {
        Row: {
          awaiting_payment_count: number | null;
          confirmed_count: number | null;
          event_id: string;
          last_registration_at: string | null;
          total_registrations: number | null;
          waitlisted_count: number | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "registrations_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Functions: {
      consume_ai_usage: {
        Args: { p_event: string; p_feature: string; p_limit: number; p_organizer: string; p_period: string };
        Returns: number;
      };
      release_module_quota: { Args: { p_amount: number; p_scope: string }; Returns: undefined };
      reserve_module_quota: {
        Args: { p_amount: number; p_limit: number; p_scope: string; p_seed: number };
        Returns: number;
      };
      add_storage_usage: { Args: { p_delta: number; p_user: string }; Returns: number };
      admin_purge_event: { Args: { target: string }; Returns: undefined };
      admin_purge_org: { Args: { target: string }; Returns: undefined };
      admin_purge_user: { Args: { target: string }; Returns: undefined };
      cleanup_is_test_data: { Args: Record<PropertyKey, never>; Returns: undefined };
      event_expense_totals: {
        Args: { p_event_id: string };
        Returns: {
          budget: number;
          category: string;
          category_spent: number;
          remaining: number;
          spent: number;
        }[];
      };
      event_ledger_totals: {
        Args: { p_event_id: string };
        Returns: {
          budget: number;
          category: string;
          category_actual: number;
          category_budget: number;
          expenses_paid: number;
          expenses_planned: number;
          income_expected: number;
          income_received: number;
          net: number;
          projected_net: number;
        }[];
      };
      get_marketing_insights: { Args: Record<PropertyKey, never>; Returns: Json };
      get_public_stats: {
        Args: Record<PropertyKey, never>;
        Returns: {
          active_organizers_count: number;
          certificates_count: number;
          events_count: number;
          institutions_count: number;
          registrations_count: number;
        }[];
      };
      is_platform_admin: { Args: Record<PropertyKey, never>; Returns: boolean };
      organizer_teams_stats: {
        Args: { p_organizer_id: string };
        Returns: {
          in_interview: number;
          leads_with_access: number;
          members_count: number;
          new_applicants_7d: number;
          open_forms: number;
          pending_invites: number;
          teams_count: number;
        }[];
      };
      redeem_promo: {
        Args: {
          p_email: string;
          p_event_id: string;
          p_group_id: string;
          p_list_price: number;
          p_promo_id: string;
          p_registration_id: string;
          p_track_id: string;
        };
        Returns: {
          discount_amount: number;
          original_amount: number;
          promo_code: string;
          total_amount: number;
        }[];
      };
      reset_wipe_all_public_data: { Args: Record<PropertyKey, never>; Returns: undefined };
      start_org_tenure: {
        Args: {
          p_club_id: string;
          p_copy_roster?: boolean;
          p_end: string;
          p_label: string;
          p_start: string;
        };
        Returns: string;
      };
      sync_event_staff_assignment_members_for: {
        Args: { p_assignment_id: string };
        Returns: undefined;
      };
      sync_hackathon_team_members_for: { Args: { p_team_id: string }; Returns: undefined };
      user_is_event_staff: { Args: { p_event_id: string }; Returns: boolean };
      user_org_ids: { Args: Record<PropertyKey, never>; Returns: string[] };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  storage: {
    Tables: {
      bucket_lifecycle_states: {
        Row: {
          bucket_id: string;
          claim_id: string | null;
          claim_until: string | null;
          continuation: Json | null;
          failure_count: number;
          generation: string | null;
          last_completed_at: string | null;
          last_error: Json | null;
          last_result: Json | null;
          last_started_at: string | null;
          last_success_at: string | null;
          next_run_at: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          bucket_id: string;
          claim_id?: string | null;
          claim_until?: string | null;
          continuation?: Json | null;
          failure_count?: number;
          generation?: string | null;
          last_completed_at?: string | null;
          last_error?: Json | null;
          last_result?: Json | null;
          last_started_at?: string | null;
          last_success_at?: string | null;
          next_run_at?: string | null;
          updated_at?: string;
        };
        Update: {
          bucket_id?: string;
          claim_id?: string | null;
          claim_until?: string | null;
          continuation?: Json | null;
          failure_count?: number;
          generation?: string | null;
          last_completed_at?: string | null;
          last_error?: Json | null;
          last_result?: Json | null;
          last_started_at?: string | null;
          last_success_at?: string | null;
          next_run_at?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "bucket_lifecycle_states_bucket_id_fkey";
            columns: ["bucket_id"];
            isOneToOne: true;
            referencedRelation: "buckets";
            referencedColumns: ["id"];
          },
        ];
      };
      buckets: {
        Row: {
          allowed_mime_types: string[] | null;
          avif_autodetection: boolean | null;
          created_at: string | null;
          file_size_limit: number | null;
          id: string;
          lifecycle_configuration: Json | null;
          lifecycle_configuration_generation: string | null;
          name: string;
          owner: string | null;
          owner_id: string | null;
          public: boolean | null;
          type: Database["storage"]["Enums"]["buckettype"];
          updated_at: string | null;
          versioning_status: string;
        };
        ComputedFields: never;
        Insert: {
          allowed_mime_types?: string[] | null;
          avif_autodetection?: boolean | null;
          created_at?: string | null;
          file_size_limit?: number | null;
          id: string;
          lifecycle_configuration?: Json | null;
          lifecycle_configuration_generation?: string | null;
          name: string;
          owner?: string | null;
          owner_id?: string | null;
          public?: boolean | null;
          type?: Database["storage"]["Enums"]["buckettype"];
          updated_at?: string | null;
          versioning_status?: string;
        };
        Update: {
          allowed_mime_types?: string[] | null;
          avif_autodetection?: boolean | null;
          created_at?: string | null;
          file_size_limit?: number | null;
          id?: string;
          lifecycle_configuration?: Json | null;
          lifecycle_configuration_generation?: string | null;
          name?: string;
          owner?: string | null;
          owner_id?: string | null;
          public?: boolean | null;
          type?: Database["storage"]["Enums"]["buckettype"];
          updated_at?: string | null;
          versioning_status?: string;
        };
        Relationships: [];
      };
      buckets_analytics: {
        Row: {
          created_at: string;
          deleted_at: string | null;
          format: string;
          id: string;
          name: string;
          type: Database["storage"]["Enums"]["buckettype"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          deleted_at?: string | null;
          format?: string;
          id?: string;
          name: string;
          type?: Database["storage"]["Enums"]["buckettype"];
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          deleted_at?: string | null;
          format?: string;
          id?: string;
          name?: string;
          type?: Database["storage"]["Enums"]["buckettype"];
          updated_at?: string;
        };
        Relationships: [];
      };
      buckets_vectors: {
        Row: {
          created_at: string;
          id: string;
          type: Database["storage"]["Enums"]["buckettype"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id: string;
          type?: Database["storage"]["Enums"]["buckettype"];
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          type?: Database["storage"]["Enums"]["buckettype"];
          updated_at?: string;
        };
        Relationships: [];
      };
      iceberg_namespaces: {
        Row: {
          bucket_name: string;
          catalog_id: string;
          created_at: string;
          id: string;
          metadata: NonNullable<Json>;
          name: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          bucket_name: string;
          catalog_id: string;
          created_at?: string;
          id?: string;
          metadata?: NonNullable<Json>;
          name: string;
          updated_at?: string;
        };
        Update: {
          bucket_name?: string;
          catalog_id?: string;
          created_at?: string;
          id?: string;
          metadata?: NonNullable<Json>;
          name?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "iceberg_namespaces_catalog_id_fkey";
            columns: ["catalog_id"];
            isOneToOne: false;
            referencedRelation: "buckets_analytics";
            referencedColumns: ["id"];
          },
        ];
      };
      iceberg_tables: {
        Row: {
          bucket_name: string;
          catalog_id: string;
          created_at: string;
          id: string;
          location: string;
          name: string;
          namespace_id: string;
          remote_table_id: string | null;
          shard_id: string | null;
          shard_key: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          bucket_name: string;
          catalog_id: string;
          created_at?: string;
          id?: string;
          location: string;
          name: string;
          namespace_id: string;
          remote_table_id?: string | null;
          shard_id?: string | null;
          shard_key?: string | null;
          updated_at?: string;
        };
        Update: {
          bucket_name?: string;
          catalog_id?: string;
          created_at?: string;
          id?: string;
          location?: string;
          name?: string;
          namespace_id?: string;
          remote_table_id?: string | null;
          shard_id?: string | null;
          shard_key?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "iceberg_tables_catalog_id_fkey";
            columns: ["catalog_id"];
            isOneToOne: false;
            referencedRelation: "buckets_analytics";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "iceberg_tables_namespace_id_fkey";
            columns: ["namespace_id"];
            isOneToOne: false;
            referencedRelation: "iceberg_namespaces";
            referencedColumns: ["id"];
          },
        ];
      };
      lifecycle_abandoned_artifacts: {
        Row: {
          attempted_at: string;
          bucket_id: string;
          key: string;
          name: string;
          version: string | null;
        };
        ComputedFields: never;
        Insert: {
          attempted_at?: string;
          bucket_id: string;
          key: string;
          name: string;
          version?: string | null;
        };
        Update: {
          attempted_at?: string;
          bucket_id?: string;
          key?: string;
          name?: string;
          version?: string | null;
        };
        Relationships: [];
      };
      migrations: {
        Row: {
          executed_at: string | null;
          hash: string;
          id: number;
          name: string;
        };
        ComputedFields: never;
        Insert: {
          executed_at?: string | null;
          hash: string;
          id: number;
          name: string;
        };
        Update: {
          executed_at?: string | null;
          hash?: string;
          id?: number;
          name?: string;
        };
        Relationships: [];
      };
      objects: {
        Row: {
          archived_at: string | null;
          bucket_id: string | null;
          created_at: string | null;
          id: string;
          is_delete_marker: boolean;
          is_versioned: boolean;
          last_accessed_at: string | null;
          metadata: Json | null;
          name: string | null;
          owner: string | null;
          owner_id: string | null;
          path_tokens: string[] | null;
          updated_at: string | null;
          user_metadata: Json | null;
          version: string | null;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          bucket_id?: string | null;
          created_at?: string | null;
          id?: string;
          is_delete_marker?: boolean;
          is_versioned?: boolean;
          last_accessed_at?: string | null;
          metadata?: Json | null;
          name?: string | null;
          owner?: string | null;
          owner_id?: string | null;
          path_tokens?: never;
          updated_at?: string | null;
          user_metadata?: Json | null;
          version?: string | null;
        };
        Update: {
          archived_at?: string | null;
          bucket_id?: string | null;
          created_at?: string | null;
          id?: string;
          is_delete_marker?: boolean;
          is_versioned?: boolean;
          last_accessed_at?: string | null;
          metadata?: Json | null;
          name?: string | null;
          owner?: string | null;
          owner_id?: string | null;
          path_tokens?: never;
          updated_at?: string | null;
          user_metadata?: Json | null;
          version?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "objects_bucketId_fkey";
            columns: ["bucket_id"];
            isOneToOne: false;
            referencedRelation: "buckets";
            referencedColumns: ["id"];
          },
        ];
      };
      s3_multipart_uploads: {
        Row: {
          bucket_id: string;
          created_at: string;
          id: string;
          in_progress_size: number;
          key: string;
          metadata: Json | null;
          owner_id: string | null;
          upload_signature: string;
          user_metadata: Json | null;
          version: string;
        };
        ComputedFields: never;
        Insert: {
          bucket_id: string;
          created_at?: string;
          id: string;
          in_progress_size?: number;
          key: string;
          metadata?: Json | null;
          owner_id?: string | null;
          upload_signature: string;
          user_metadata?: Json | null;
          version: string;
        };
        Update: {
          bucket_id?: string;
          created_at?: string;
          id?: string;
          in_progress_size?: number;
          key?: string;
          metadata?: Json | null;
          owner_id?: string | null;
          upload_signature?: string;
          user_metadata?: Json | null;
          version?: string;
        };
        Relationships: [
          {
            foreignKeyName: "s3_multipart_uploads_bucket_id_fkey";
            columns: ["bucket_id"];
            isOneToOne: false;
            referencedRelation: "buckets";
            referencedColumns: ["id"];
          },
        ];
      };
      s3_multipart_uploads_parts: {
        Row: {
          bucket_id: string;
          created_at: string;
          etag: string;
          id: string;
          key: string;
          owner_id: string | null;
          part_number: number;
          size: number;
          upload_id: string;
          version: string;
        };
        ComputedFields: never;
        Insert: {
          bucket_id: string;
          created_at?: string;
          etag: string;
          id?: string;
          key: string;
          owner_id?: string | null;
          part_number: number;
          size?: number;
          upload_id: string;
          version: string;
        };
        Update: {
          bucket_id?: string;
          created_at?: string;
          etag?: string;
          id?: string;
          key?: string;
          owner_id?: string | null;
          part_number?: number;
          size?: number;
          upload_id?: string;
          version?: string;
        };
        Relationships: [
          {
            foreignKeyName: "s3_multipart_uploads_parts_bucket_id_fkey";
            columns: ["bucket_id"];
            isOneToOne: false;
            referencedRelation: "buckets";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "s3_multipart_uploads_parts_upload_id_fkey";
            columns: ["upload_id"];
            isOneToOne: false;
            referencedRelation: "s3_multipart_uploads";
            referencedColumns: ["id"];
          },
        ];
      };
      vector_indexes: {
        Row: {
          bucket_id: string;
          created_at: string;
          data_type: string;
          dimension: number;
          distance_metric: string;
          id: string;
          metadata_configuration: Json | null;
          name: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          bucket_id: string;
          created_at?: string;
          data_type: string;
          dimension: number;
          distance_metric: string;
          id?: string;
          metadata_configuration?: Json | null;
          name: string;
          updated_at?: string;
        };
        Update: {
          bucket_id?: string;
          created_at?: string;
          data_type?: string;
          dimension?: number;
          distance_metric?: string;
          id?: string;
          metadata_configuration?: Json | null;
          name?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "vector_indexes_bucket_id_fkey";
            columns: ["bucket_id"];
            isOneToOne: false;
            referencedRelation: "buckets_vectors";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      allow_any_operation: { Args: { expected_operations: string[] }; Returns: boolean };
      allow_only_operation: { Args: { expected_operation: string }; Returns: boolean };
      can_insert_object: {
        Args: { bucketid: string; metadata: Json; name: string; owner: string };
        Returns: undefined;
      };
      delete_lifecycle_objects: {
        Args: { object_ids: string[] };
        Returns: {
          id: string;
          is_delete_marker: boolean;
          metadata: Json;
        }[];
      };
      extension: { Args: { name: string }; Returns: string };
      filename: { Args: { name: string }; Returns: string };
      foldername: { Args: { name: string }; Returns: string[] };
      get_common_prefix: {
        Args: { p_delimiter: string; p_key: string; p_prefix: string };
        Returns: string;
      };
      get_size_by_bucket: {
        Args: { delete_markers?: string; noncurrent_versions?: string };
        Returns: {
          bucket_id: string;
          size: number;
        }[];
      };
      list_multipart_uploads_with_delimiter: {
        Args: {
          bucket_id: string;
          delimiter_param: string;
          max_keys?: number;
          next_key_token?: string;
          next_upload_token?: string;
          prefix_param: string;
          raw_prefix_param?: string;
        };
        Returns: {
          created_at: string;
          id: string;
          key: string;
        }[];
      };
      list_objects_with_delimiter: {
        Args: {
          _bucket_id: string;
          delete_markers?: string;
          delimiter_param: string;
          max_keys?: number;
          next_token?: string;
          next_token_archived_at?: string;
          next_token_version?: string;
          noncurrent_versions?: string;
          prefix_param: string;
          sort_order?: string;
          start_after?: string;
        };
        Returns: {
          archived_at: string;
          created_at: string;
          id: string;
          is_delete_marker: boolean;
          is_versioned: boolean;
          last_accessed_at: string;
          metadata: Json;
          name: string;
          updated_at: string;
          version: string;
        }[];
      };
      operation: { Args: Record<PropertyKey, never>; Returns: string };
      reconcile_lifecycle_state: {
        Args: { policy_changed: boolean; target_bucket_id: string };
        Returns: undefined;
      };
      search: {
        Args: {
          bucketname: string;
          delete_markers?: string;
          levels?: number;
          limits?: number;
          noncurrent_versions?: string;
          offsets?: number;
          prefix: string;
          search?: string;
          sortcolumn?: string;
          sortorder?: string;
        };
        Returns: {
          archived_at: string;
          created_at: string;
          id: string;
          is_delete_marker: boolean;
          is_versioned: boolean;
          last_accessed_at: string;
          metadata: Json;
          name: string;
          updated_at: string;
          version: string;
        }[];
      };
      search_by_timestamp: {
        Args: {
          delete_markers?: string;
          noncurrent_versions?: string;
          p_bucket_id: string;
          p_level: number;
          p_limit: number;
          p_prefix: string;
          p_sort_column: string;
          p_sort_column_after: string;
          p_sort_order: string;
          p_start_after: string;
          p_start_after_version?: string;
        };
        Returns: {
          archived_at: string;
          created_at: string;
          id: string;
          is_delete_marker: boolean;
          is_versioned: boolean;
          key: string;
          last_accessed_at: string;
          metadata: Json;
          name: string;
          updated_at: string;
          version: string;
        }[];
      };
      search_v2: {
        Args: {
          bucket_name: string;
          delete_markers?: string;
          levels?: number;
          limits?: number;
          noncurrent_versions?: string;
          prefix: string;
          sort_column?: string;
          sort_column_after?: string;
          sort_order?: string;
          start_after?: string;
          start_after_archived_at?: string;
          start_after_is_continuation?: boolean;
          start_after_version?: string;
        };
        Returns: {
          archived_at: string;
          created_at: string;
          id: string;
          is_delete_marker: boolean;
          is_versioned: boolean;
          key: string;
          last_accessed_at: string;
          metadata: Json;
          name: string;
          updated_at: string;
          version: string;
        }[];
      };
    };
    Enums: {
      buckettype: "STANDARD" | "ANALYTICS" | "VECTOR";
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
  storage: {
    Enums: {
      buckettype: ["STANDARD", "ANALYTICS", "VECTOR"],
    },
  },
} as const;
