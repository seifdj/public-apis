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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      admin_audit: {
        Row: {
          action: string
          admin_id: string | null
          created_at: string
          details: NonNullable<Json>
          id: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          admin_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          user_id?: string | null
        }
        Update: {
          action?: string
          admin_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "admin_audit_admin_id_fkey"
            columns: ["admin_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "admin_audit_admin_id_fkey"
            columns: ["admin_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "admin_audit_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "admin_audit_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      announcement_dismissals: {
        Row: {
          announcement_id: string
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          announcement_id: string
          created_at?: string
          user_id: string
        }
        Update: {
          announcement_id?: string
          created_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "announcement_dismissals_announcement_id_fkey"
            columns: ["announcement_id"]
            isOneToOne: false
            referencedRelation: "announcements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "announcement_dismissals_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "announcement_dismissals_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      announcements: {
        Row: {
          audience: string
          banner_until: string | null
          body: string
          created_at: string
          id: string
          open: string | null
          recipients: number
          sent_by: string | null
          title: string
          zone: string | null
        }
        ComputedFields: never
        Insert: {
          audience: string
          banner_until?: string | null
          body: string
          created_at?: string
          id?: string
          open?: string | null
          recipients?: number
          sent_by?: string | null
          title: string
          zone?: string | null
        }
        Update: {
          audience?: string
          banner_until?: string | null
          body?: string
          created_at?: string
          id?: string
          open?: string | null
          recipients?: number
          sent_by?: string | null
          title?: string
          zone?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "announcements_sent_by_fkey"
            columns: ["sent_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "announcements_sent_by_fkey"
            columns: ["sent_by"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      app_settings: {
        Row: {
          description: string | null
          key: string
          updated_at: string
          updated_by: string | null
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          description?: string | null
          key: string
          updated_at?: string
          updated_by?: string | null
          value: NonNullable<Json>
        }
        Update: {
          description?: string | null
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "app_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "app_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      banned_keywords: {
        Row: {
          created_at: string
          created_by: string | null
          id: number
          severity: string
          term: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: number
          severity: string
          term: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: number
          severity?: string
          term?: string
        }
        Relationships: [
          {
            foreignKeyName: "banned_keywords_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "banned_keywords_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      blocks: {
        Row: {
          blocked_id: string
          blocker_id: string
          created_at: string
        }
        ComputedFields: never
        Insert: {
          blocked_id: string
          blocker_id: string
          created_at?: string
        }
        Update: {
          blocked_id?: string
          blocker_id?: string
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "blocks_blocked_id_fkey"
            columns: ["blocked_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "blocks_blocked_id_fkey"
            columns: ["blocked_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "blocks_blocker_id_fkey"
            columns: ["blocker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "blocks_blocker_id_fkey"
            columns: ["blocker_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      categories: {
        Row: {
          audience: boolean
          icon: string
          id: number
          is_active: boolean
          label: string
          parent_id: number | null
          sides: string[]
          slug: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          audience?: boolean
          icon: string
          id?: number
          is_active?: boolean
          label: string
          parent_id?: number | null
          sides?: string[]
          slug: string
          sort_order?: number
        }
        Update: {
          audience?: boolean
          icon?: string
          id?: number
          is_active?: boolean
          label?: string
          parent_id?: number | null
          sides?: string[]
          slug?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "categories_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      cities: {
        Row: {
          department: string
          district: number | null
          id: number
          insee_code: string
          location: unknown
          name: string
          parent_id: number | null
          population: number | null
          postal_codes: string[]
          region: string | null
          slug: string
        }
        ComputedFields: never
        Insert: {
          department: string
          district?: number | null
          id: number
          insee_code: string
          location: unknown
          name: string
          parent_id?: number | null
          population?: number | null
          postal_codes?: string[]
          region?: string | null
          slug: string
        }
        Update: {
          department?: string
          district?: number | null
          id?: number
          insee_code?: string
          location?: unknown
          name?: string
          parent_id?: number | null
          population?: number | null
          postal_codes?: string[]
          region?: string | null
          slug?: string
        }
        Relationships: [
          {
            foreignKeyName: "cities_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "cities"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          client_id: string
          client_unread: number
          created_at: string
          id: string
          is_request_pending: boolean
          last_message_at: string | null
          last_message_kind: Database["public"]["Enums"]["message_kind"] | null
          last_message_preview: string | null
          last_post_id: string | null
          last_sender_id: string | null
          review_prompted_at: string | null
          seller_id: string
          seller_unread: number
          shop_id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          client_unread?: number
          created_at?: string
          id?: string
          is_request_pending?: boolean
          last_message_at?: string | null
          last_message_kind?: Database["public"]["Enums"]["message_kind"] | null
          last_message_preview?: string | null
          last_post_id?: string | null
          last_sender_id?: string | null
          review_prompted_at?: string | null
          seller_id: string
          seller_unread?: number
          shop_id: string
        }
        Update: {
          client_id?: string
          client_unread?: number
          created_at?: string
          id?: string
          is_request_pending?: boolean
          last_message_at?: string | null
          last_message_kind?: Database["public"]["Enums"]["message_kind"] | null
          last_message_preview?: string | null
          last_post_id?: string | null
          last_sender_id?: string | null
          review_prompted_at?: string | null
          seller_id?: string
          seller_unread?: number
          shop_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversations_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_last_post_id_fkey"
            columns: ["last_post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_post_usage: {
        Row: {
          count: number
          day: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          count?: number
          day: string
          user_id: string
        }
        Update: {
          count?: number
          day?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "daily_post_usage_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "daily_post_usage_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      device_tokens: {
        Row: {
          created_at: string
          expo_token: string
          id: string
          last_seen_at: string
          platform: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expo_token: string
          id?: string
          last_seen_at?: string
          platform: string
          user_id: string
        }
        Update: {
          created_at?: string
          expo_token?: string
          id?: string
          last_seen_at?: string
          platform?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "device_tokens_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "device_tokens_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      follows: {
        Row: {
          created_at: string
          follower_id: string
          shop_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          follower_id: string
          shop_id: string
        }
        Update: {
          created_at?: string
          follower_id?: string
          shop_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "follows_follower_id_fkey"
            columns: ["follower_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "follows_follower_id_fkey"
            columns: ["follower_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "follows_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
        ]
      }
      likes: {
        Row: {
          created_at: string
          post_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          post_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "likes_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "likes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "likes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      link_domains: {
        Row: {
          created_at: string
          created_by: string | null
          domain: string
          kind: string
          note: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          domain: string
          kind: string
          note?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          domain?: string
          kind?: string
          note?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "link_domains_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "link_domains_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          body: string | null
          conversation_id: string
          created_at: string
          id: string
          kind: Database["public"]["Enums"]["message_kind"]
          media_path: string | null
          post_id: string | null
          read_at: string | null
          sender_id: string
          visibility: Database["public"]["Enums"]["visibility"]
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          conversation_id: string
          created_at?: string
          id?: string
          kind?: Database["public"]["Enums"]["message_kind"]
          media_path?: string | null
          post_id?: string | null
          read_at?: string | null
          sender_id: string
          visibility?: Database["public"]["Enums"]["visibility"]
        }
        Update: {
          body?: string | null
          conversation_id?: string
          created_at?: string
          id?: string
          kind?: Database["public"]["Enums"]["message_kind"]
          media_path?: string | null
          post_id?: string | null
          read_at?: string | null
          sender_id?: string
          visibility?: Database["public"]["Enums"]["visibility"]
        }
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      moderation_actions: {
        Row: {
          action: Database["public"]["Enums"]["moderation_action_kind"]
          appeal_decided_at: string | null
          appeal_decided_by: string | null
          appeal_note: string | null
          appeal_status: Database["public"]["Enums"]["appeal_status"]
          appeal_text: string | null
          appealed_at: string | null
          city_id: number
          created_at: string
          department: string
          id: string
          message_id: string | null
          moderator_id: string | null
          post_id: string | null
          reason: string
          reports_closed: number
          reverted_at: string | null
          reverts_action_id: string | null
          review_id: string | null
          shop_id: string | null
          suspended_until: string | null
          target_type: Database["public"]["Enums"]["report_target"]
          target_user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: Database["public"]["Enums"]["moderation_action_kind"]
          appeal_decided_at?: string | null
          appeal_decided_by?: string | null
          appeal_note?: string | null
          appeal_status?: Database["public"]["Enums"]["appeal_status"]
          appeal_text?: string | null
          appealed_at?: string | null
          city_id: number
          created_at?: string
          department: string
          id?: string
          message_id?: string | null
          moderator_id?: string | null
          post_id?: string | null
          reason: string
          reports_closed?: number
          reverted_at?: string | null
          reverts_action_id?: string | null
          review_id?: string | null
          shop_id?: string | null
          suspended_until?: string | null
          target_type: Database["public"]["Enums"]["report_target"]
          target_user_id?: string | null
        }
        Update: {
          action?: Database["public"]["Enums"]["moderation_action_kind"]
          appeal_decided_at?: string | null
          appeal_decided_by?: string | null
          appeal_note?: string | null
          appeal_status?: Database["public"]["Enums"]["appeal_status"]
          appeal_text?: string | null
          appealed_at?: string | null
          city_id?: number
          created_at?: string
          department?: string
          id?: string
          message_id?: string | null
          moderator_id?: string | null
          post_id?: string | null
          reason?: string
          reports_closed?: number
          reverted_at?: string | null
          reverts_action_id?: string | null
          review_id?: string | null
          shop_id?: string | null
          suspended_until?: string | null
          target_type?: Database["public"]["Enums"]["report_target"]
          target_user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "moderation_actions_appeal_decided_by_fkey"
            columns: ["appeal_decided_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "moderation_actions_appeal_decided_by_fkey"
            columns: ["appeal_decided_by"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "moderation_actions_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "moderation_actions_moderator_id_fkey"
            columns: ["moderator_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "moderation_actions_moderator_id_fkey"
            columns: ["moderator_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "moderation_actions_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "moderation_actions_reverts_action_id_fkey"
            columns: ["reverts_action_id"]
            isOneToOne: false
            referencedRelation: "moderation_actions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "moderation_actions_review_id_fkey"
            columns: ["review_id"]
            isOneToOne: false
            referencedRelation: "reviews"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "moderation_actions_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "moderation_actions_target_user_id_fkey"
            columns: ["target_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "moderation_actions_target_user_id_fkey"
            columns: ["target_user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          data: NonNullable<Json>
          id: string
          kind: Database["public"]["Enums"]["notification_kind"]
          pushed_at: string | null
          read_at: string | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          data?: NonNullable<Json>
          id?: string
          kind: Database["public"]["Enums"]["notification_kind"]
          pushed_at?: string | null
          read_at?: string | null
          title: string
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          data?: NonNullable<Json>
          id?: string
          kind?: Database["public"]["Enums"]["notification_kind"]
          pushed_at?: string | null
          read_at?: string | null
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      post_credits: {
        Row: {
          amount: number
          created_at: string
          expires_at: string
          id: string
          note: string | null
          purchase_id: string | null
          remaining: number
          source: Database["public"]["Enums"]["credit_source"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          expires_at: string
          id?: string
          note?: string | null
          purchase_id?: string | null
          remaining: number
          source: Database["public"]["Enums"]["credit_source"]
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          expires_at?: string
          id?: string
          note?: string | null
          purchase_id?: string | null
          remaining?: number
          source?: Database["public"]["Enums"]["credit_source"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_credits_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_credits_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      post_media: {
        Row: {
          blurhash: string | null
          created_at: string
          duration_s: number | null
          height: number | null
          id: string
          kind: Database["public"]["Enums"]["media_kind"]
          mux_asset_id: string | null
          mux_playback_id: string | null
          mux_upload_id: string | null
          position: number
          post_id: string
          storage_path: string | null
          video_state: Database["public"]["Enums"]["video_state"] | null
          width: number | null
        }
        ComputedFields: never
        Insert: {
          blurhash?: string | null
          created_at?: string
          duration_s?: number | null
          height?: number | null
          id?: string
          kind: Database["public"]["Enums"]["media_kind"]
          mux_asset_id?: string | null
          mux_playback_id?: string | null
          mux_upload_id?: string | null
          position?: number
          post_id: string
          storage_path?: string | null
          video_state?: Database["public"]["Enums"]["video_state"] | null
          width?: number | null
        }
        Update: {
          blurhash?: string | null
          created_at?: string
          duration_s?: number | null
          height?: number | null
          id?: string
          kind?: Database["public"]["Enums"]["media_kind"]
          mux_asset_id?: string | null
          mux_playback_id?: string | null
          mux_upload_id?: string | null
          position?: number
          post_id?: string
          storage_path?: string | null
          video_state?: Database["public"]["Enums"]["video_state"] | null
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "post_media_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      post_stats_daily: {
        Row: {
          day: string
          post_id: string
          views: number
        }
        ComputedFields: never
        Insert: {
          day: string
          post_id: string
          views?: number
        }
        Update: {
          day?: string
          post_id?: string
          views?: number
        }
        Relationships: [
          {
            foreignKeyName: "post_stats_daily_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      post_views: {
        Row: {
          post_id: string
          viewed_hour: string
          viewer_id: string
        }
        ComputedFields: never
        Insert: {
          post_id: string
          viewed_hour: string
          viewer_id: string
        }
        Update: {
          post_id?: string
          viewed_hour?: string
          viewer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_views_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_views_viewer_id_fkey"
            columns: ["viewer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_views_viewer_id_fkey"
            columns: ["viewer_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      posts: {
        Row: {
          approved_at: string | null
          audience: Database["public"]["Enums"]["audience"] | null
          author_id: string
          bumped_at: string
          category_id: number
          city_id: number
          conversations_count: number
          created_at: string
          currency: string
          deleted_at: string | null
          description: string | null
          expires_at: string
          hashtags: string[]
          id: string
          is_showcase: boolean
          likes_count: number
          location: unknown
          price_cents: number | null
          price_mode: Database["public"]["Enums"]["price_mode"]
          published_at: string
          review_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          saves_count: number
          search_vector: unknown
          shop_id: string
          status: Database["public"]["Enums"]["post_status"]
          subcategory_id: number | null
          submitted_at: string
          title: string
          type: Database["public"]["Enums"]["post_type"]
          updated_at: string
          views_count: number
          visibility: Database["public"]["Enums"]["visibility"]
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          audience?: Database["public"]["Enums"]["audience"] | null
          author_id: string
          bumped_at?: string
          category_id: number
          city_id: number
          conversations_count?: number
          created_at?: string
          currency?: string
          deleted_at?: string | null
          description?: string | null
          expires_at: string
          hashtags?: string[]
          id?: string
          is_showcase?: boolean
          likes_count?: number
          location: unknown
          price_cents?: number | null
          price_mode?: Database["public"]["Enums"]["price_mode"]
          published_at?: string
          review_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          saves_count?: number
          search_vector?: never
          shop_id: string
          status?: Database["public"]["Enums"]["post_status"]
          subcategory_id?: number | null
          submitted_at?: string
          title: string
          type: Database["public"]["Enums"]["post_type"]
          updated_at?: string
          views_count?: number
          visibility?: Database["public"]["Enums"]["visibility"]
        }
        Update: {
          approved_at?: string | null
          audience?: Database["public"]["Enums"]["audience"] | null
          author_id?: string
          bumped_at?: string
          category_id?: number
          city_id?: number
          conversations_count?: number
          created_at?: string
          currency?: string
          deleted_at?: string | null
          description?: string | null
          expires_at?: string
          hashtags?: string[]
          id?: string
          is_showcase?: boolean
          likes_count?: number
          location?: unknown
          price_cents?: number | null
          price_mode?: Database["public"]["Enums"]["price_mode"]
          published_at?: string
          review_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          saves_count?: number
          search_vector?: never
          shop_id?: string
          status?: Database["public"]["Enums"]["post_status"]
          subcategory_id?: number | null
          submitted_at?: string
          title?: string
          type?: Database["public"]["Enums"]["post_type"]
          updated_at?: string
          views_count?: number
          visibility?: Database["public"]["Enums"]["visibility"]
        }
        Relationships: [
          {
            foreignKeyName: "posts_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "posts_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "posts_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "posts_city_id_fkey"
            columns: ["city_id"]
            isOneToOne: false
            referencedRelation: "cities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "posts_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "posts_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "posts_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "posts_subcategory_id_fkey"
            columns: ["subcategory_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          active_mode: Database["public"]["Enums"]["active_mode"]
          avatar_url: string | null
          city_id: number | null
          created_at: string
          deleted_at: string | null
          display_name: string
          id: string
          is_admin: boolean
          is_moderator: boolean
          location: unknown
          moderation_scope:
            | Database["public"]["Enums"]["moderation_scope"]
            | null
          moderation_zone: string | null
          phone_verified: boolean
          referral_code: string
          referred_by: string | null
          role: Database["public"]["Enums"]["user_role"]
          suspended_until: string | null
          terms_accepted_at: string | null
          updated_at: string
          username: string
        }
        ComputedFields: never
        Insert: {
          active_mode?: Database["public"]["Enums"]["active_mode"]
          avatar_url?: string | null
          city_id?: number | null
          created_at?: string
          deleted_at?: string | null
          display_name: string
          id: string
          is_admin?: boolean
          is_moderator?: boolean
          location?: unknown
          moderation_scope?:
            | Database["public"]["Enums"]["moderation_scope"]
            | null
          moderation_zone?: string | null
          phone_verified?: boolean
          referral_code?: string
          referred_by?: string | null
          role?: Database["public"]["Enums"]["user_role"]
          suspended_until?: string | null
          terms_accepted_at?: string | null
          updated_at?: string
          username: string
        }
        Update: {
          active_mode?: Database["public"]["Enums"]["active_mode"]
          avatar_url?: string | null
          city_id?: number | null
          created_at?: string
          deleted_at?: string | null
          display_name?: string
          id?: string
          is_admin?: boolean
          is_moderator?: boolean
          location?: unknown
          moderation_scope?:
            | Database["public"]["Enums"]["moderation_scope"]
            | null
          moderation_zone?: string | null
          phone_verified?: boolean
          referral_code?: string
          referred_by?: string | null
          role?: Database["public"]["Enums"]["user_role"]
          suspended_until?: string | null
          terms_accepted_at?: string | null
          updated_at?: string
          username?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_city_id_fkey"
            columns: ["city_id"]
            isOneToOne: false
            referencedRelation: "cities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_referred_by_fkey"
            columns: ["referred_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_referred_by_fkey"
            columns: ["referred_by"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      referrals: {
        Row: {
          code_used: string
          created_at: string
          id: string
          referee_id: string
          referrer_id: string
          rewarded_at: string | null
        }
        ComputedFields: never
        Insert: {
          code_used: string
          created_at?: string
          id?: string
          referee_id: string
          referrer_id: string
          rewarded_at?: string | null
        }
        Update: {
          code_used?: string
          created_at?: string
          id?: string
          referee_id?: string
          referrer_id?: string
          rewarded_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "referrals_referee_id_fkey"
            columns: ["referee_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referrals_referee_id_fkey"
            columns: ["referee_id"]
            isOneToOne: true
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referrals_referrer_id_fkey"
            columns: ["referrer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referrals_referrer_id_fkey"
            columns: ["referrer_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      reports: {
        Row: {
          action_id: string | null
          city_id: number
          created_at: string
          department: string
          details: string | null
          handled_at: string | null
          handled_by: string | null
          id: string
          message_id: string | null
          post_id: string | null
          reason: Database["public"]["Enums"]["report_reason"]
          reporter_id: string | null
          review_id: string | null
          shop_id: string
          status: Database["public"]["Enums"]["report_status"]
          target_type: Database["public"]["Enums"]["report_target"]
        }
        ComputedFields: never
        Insert: {
          action_id?: string | null
          city_id: number
          created_at?: string
          department: string
          details?: string | null
          handled_at?: string | null
          handled_by?: string | null
          id?: string
          message_id?: string | null
          post_id?: string | null
          reason: Database["public"]["Enums"]["report_reason"]
          reporter_id?: string | null
          review_id?: string | null
          shop_id: string
          status?: Database["public"]["Enums"]["report_status"]
          target_type: Database["public"]["Enums"]["report_target"]
        }
        Update: {
          action_id?: string | null
          city_id?: number
          created_at?: string
          department?: string
          details?: string | null
          handled_at?: string | null
          handled_by?: string | null
          id?: string
          message_id?: string | null
          post_id?: string | null
          reason?: Database["public"]["Enums"]["report_reason"]
          reporter_id?: string | null
          review_id?: string | null
          shop_id?: string
          status?: Database["public"]["Enums"]["report_status"]
          target_type?: Database["public"]["Enums"]["report_target"]
        }
        Relationships: [
          {
            foreignKeyName: "reports_action_id_fkey"
            columns: ["action_id"]
            isOneToOne: false
            referencedRelation: "moderation_actions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_handled_by_fkey"
            columns: ["handled_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_handled_by_fkey"
            columns: ["handled_by"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_review_id_fkey"
            columns: ["review_id"]
            isOneToOne: false
            referencedRelation: "reviews"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
        ]
      }
      reviews: {
        Row: {
          author_id: string
          body: string | null
          conversation_id: string | null
          created_at: string
          id: string
          rating: number
          shop_id: string
          updated_at: string
          visibility: Database["public"]["Enums"]["visibility"]
        }
        ComputedFields: never
        Insert: {
          author_id: string
          body?: string | null
          conversation_id?: string | null
          created_at?: string
          id?: string
          rating: number
          shop_id: string
          updated_at?: string
          visibility?: Database["public"]["Enums"]["visibility"]
        }
        Update: {
          author_id?: string
          body?: string | null
          conversation_id?: string | null
          created_at?: string
          id?: string
          rating?: number
          shop_id?: string
          updated_at?: string
          visibility?: Database["public"]["Enums"]["visibility"]
        }
        Relationships: [
          {
            foreignKeyName: "reviews_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reviews_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reviews_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reviews_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
        ]
      }
      saves: {
        Row: {
          created_at: string
          post_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          post_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "saves_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "saves_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "saves_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      search_alerts: {
        Row: {
          category_id: number | null
          city_id: number | null
          created_at: string
          id: string
          is_active: boolean
          last_notified_at: string | null
          price_max_cents: number | null
          price_min_cents: number | null
          query: string | null
          radius_km: number | null
          type: Database["public"]["Enums"]["post_type"] | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category_id?: number | null
          city_id?: number | null
          created_at?: string
          id?: string
          is_active?: boolean
          last_notified_at?: string | null
          price_max_cents?: number | null
          price_min_cents?: number | null
          query?: string | null
          radius_km?: number | null
          type?: Database["public"]["Enums"]["post_type"] | null
          user_id: string
        }
        Update: {
          category_id?: number | null
          city_id?: number | null
          created_at?: string
          id?: string
          is_active?: boolean
          last_notified_at?: string | null
          price_max_cents?: number | null
          price_min_cents?: number | null
          query?: string | null
          radius_km?: number | null
          type?: Database["public"]["Enums"]["post_type"] | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "search_alerts_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "search_alerts_city_id_fkey"
            columns: ["city_id"]
            isOneToOne: false
            referencedRelation: "cities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "search_alerts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "search_alerts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      shop_link_clicks: {
        Row: {
          day: string
          shop_id: string
          viewer_id: string
        }
        ComputedFields: never
        Insert: {
          day?: string
          shop_id: string
          viewer_id: string
        }
        Update: {
          day?: string
          shop_id?: string
          viewer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shop_link_clicks_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shop_link_clicks_viewer_id_fkey"
            columns: ["viewer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shop_link_clicks_viewer_id_fkey"
            columns: ["viewer_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      shop_link_reports: {
        Row: {
          created_at: string
          details: string | null
          reporter_id: string
          shop_id: string
          url: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          details?: string | null
          reporter_id: string
          shop_id: string
          url: string
        }
        Update: {
          created_at?: string
          details?: string | null
          reporter_id?: string
          shop_id?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "shop_link_reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shop_link_reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shop_link_reports_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
        ]
      }
      shop_slug_history: {
        Row: {
          changed_at: string
          shop_id: string
          slug: string
        }
        ComputedFields: never
        Insert: {
          changed_at?: string
          shop_id: string
          slug: string
        }
        Update: {
          changed_at?: string
          shop_id?: string
          slug?: string
        }
        Relationships: [
          {
            foreignKeyName: "shop_slug_history_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
        ]
      }
      shop_links: {
        Row: {
          approved_site: string | null
          checked_at: string | null
          clicks: number
          created_at: string
          decided_at: string | null
          decided_by: string | null
          domain_created: string | null
          fails: number
          final_host: string | null
          final_url: string | null
          host: string
          http_status: number | null
          next_check_at: string | null
          page_title: string | null
          reason: string | null
          shop_id: string
          status: Database["public"]["Enums"]["link_status"]
          updated_at: string
          url: string
        }
        ComputedFields: never
        Insert: {
          approved_site?: string | null
          checked_at?: string | null
          clicks?: number
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          domain_created?: string | null
          fails?: number
          final_host?: string | null
          final_url?: string | null
          host: string
          http_status?: number | null
          next_check_at?: string | null
          page_title?: string | null
          reason?: string | null
          shop_id: string
          status?: Database["public"]["Enums"]["link_status"]
          updated_at?: string
          url: string
        }
        Update: {
          approved_site?: string | null
          checked_at?: string | null
          clicks?: number
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          domain_created?: string | null
          fails?: number
          final_host?: string | null
          final_url?: string | null
          host?: string
          http_status?: number | null
          next_check_at?: string | null
          page_title?: string | null
          reason?: string | null
          shop_id?: string
          status?: Database["public"]["Enums"]["link_status"]
          updated_at?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "shop_links_decided_by_fkey"
            columns: ["decided_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shop_links_decided_by_fkey"
            columns: ["decided_by"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shop_links_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: true
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
        ]
      }
      shop_stats_daily: {
        Row: {
          day: string
          messages: number
          new_followers: number
          shop_id: string
          views: number
        }
        ComputedFields: never
        Insert: {
          day: string
          messages?: number
          new_followers?: number
          shop_id: string
          views?: number
        }
        Update: {
          day?: string
          messages?: number
          new_followers?: number
          shop_id?: string
          views?: number
        }
        Relationships: [
          {
            foreignKeyName: "shop_stats_daily_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
        ]
      }
      shops: {
        Row: {
          avatar_url: string | null
          back_on: string | null
          bio: string | null
          city_id: number
          cover_url: string | null
          created_at: string
          deleted_at: string | null
          delivery_delay: string | null
          delivery_fee_cents: number | null
          delivery_free_from_cents: number | null
          delivery_km: number | null
          delivery_note: string | null
          followers_count: number
          hours: Json | null
          founder_rank: number | null
          id: string
          instagram: string | null
          is_founder: boolean
          location: unknown
          name: string
          offer_types: Database["public"]["Enums"]["post_type"][]
          owner_id: string
          paused_at: string | null
          payment_methods: string[]
          pickup: boolean
          plus_until: string | null
          posts_count: number
          rating_avg: number | null
          rating_count: number
          reply_minutes: number | null
          ships: boolean
          specialties: number[]
          kinds: string[]
          address: string | null
          slug: string
          slug_changed_at: string | null
          snapchat: string | null
          status: Database["public"]["Enums"]["shop_status"]
          style: NonNullable<Json>
          tagline: string | null
          theme: string
          tiktok: string | null
          updated_at: string
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          back_on?: string | null
          bio?: string | null
          city_id: number
          cover_url?: string | null
          created_at?: string
          deleted_at?: string | null
          delivery_delay?: string | null
          delivery_fee_cents?: number | null
          delivery_free_from_cents?: number | null
          delivery_km?: number | null
          delivery_note?: string | null
          followers_count?: number
          hours?: Json | null
          founder_rank?: number | null
          id?: string
          instagram?: string | null
          is_founder?: boolean
          location: unknown
          name: string
          offer_types?: Database["public"]["Enums"]["post_type"][]
          owner_id: string
          paused_at?: string | null
          payment_methods?: string[]
          pickup?: boolean
          plus_until?: string | null
          posts_count?: number
          rating_avg?: number | null
          rating_count?: number
          reply_minutes?: number | null
          ships?: boolean
          specialties?: number[]
          kinds?: string[]
          address?: string | null
          slug: string
          slug_changed_at?: string | null
          snapchat?: string | null
          status?: Database["public"]["Enums"]["shop_status"]
          style?: NonNullable<Json>
          tagline?: string | null
          theme?: string
          tiktok?: string | null
          updated_at?: string
          whatsapp?: string | null
        }
        Update: {
          avatar_url?: string | null
          back_on?: string | null
          bio?: string | null
          city_id?: number
          cover_url?: string | null
          created_at?: string
          deleted_at?: string | null
          delivery_delay?: string | null
          delivery_fee_cents?: number | null
          delivery_free_from_cents?: number | null
          delivery_km?: number | null
          delivery_note?: string | null
          followers_count?: number
          hours?: Json | null
          founder_rank?: number | null
          id?: string
          instagram?: string | null
          is_founder?: boolean
          location?: unknown
          name?: string
          offer_types?: Database["public"]["Enums"]["post_type"][]
          owner_id?: string
          paused_at?: string | null
          payment_methods?: string[]
          pickup?: boolean
          plus_until?: string | null
          posts_count?: number
          rating_avg?: number | null
          rating_count?: number
          reply_minutes?: number | null
          ships?: boolean
          specialties?: number[]
          kinds?: string[]
          address?: string | null
          slug?: string
          slug_changed_at?: string | null
          snapchat?: string | null
          status?: Database["public"]["Enums"]["shop_status"]
          style?: NonNullable<Json>
          tagline?: string | null
          theme?: string
          tiktok?: string | null
          updated_at?: string
          whatsapp?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "shops_city_id_fkey"
            columns: ["city_id"]
            isOneToOne: false
            referencedRelation: "cities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shops_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shops_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: true
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      storage_trash: {
        Row: {
          attempts: number
          bucket: string
          created_at: string
          done_at: string | null
          last_error: string | null
          name: string
          next_try_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          bucket: string
          created_at?: string
          done_at?: string | null
          last_error?: string | null
          name: string
          next_try_at?: string
        }
        Update: {
          attempts?: number
          bucket?: string
          created_at?: string
          done_at?: string | null
          last_error?: string | null
          name?: string
          next_try_at?: string
        }
        Relationships: []
      }
      subscriptions: {
        Row: {
          created_at: string
          expires_at: string
          granted_by: string | null
          note: string | null
          product: string | null
          source: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at: string
          granted_by?: string | null
          note?: string | null
          product?: string | null
          source: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          granted_by?: string | null
          note?: string | null
          product?: string | null
          source?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_granted_by_fkey"
            columns: ["granted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_granted_by_fkey"
            columns: ["granted_by"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      video_trash: {
        Row: {
          asset_id: string
          attempts: number
          created_at: string
          done_at: string | null
          last_error: string | null
          next_try_at: string
          reason: string
        }
        ComputedFields: never
        Insert: {
          asset_id: string
          attempts?: number
          created_at?: string
          done_at?: string | null
          last_error?: string | null
          next_try_at?: string
          reason: string
        }
        Update: {
          asset_id?: string
          attempts?: number
          created_at?: string
          done_at?: string | null
          last_error?: string | null
          next_try_at?: string
          reason?: string
        }
        Relationships: []
      }
      video_uploads: {
        Row: {
          asset_id: string | null
          created_at: string
          duration_s: number | null
          error: string | null
          playback_id: string | null
          state: Database["public"]["Enums"]["video_state"]
          updated_at: string
          upload_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          asset_id?: string | null
          created_at?: string
          duration_s?: number | null
          error?: string | null
          playback_id?: string | null
          state?: Database["public"]["Enums"]["video_state"]
          updated_at?: string
          upload_id: string
          user_id: string
        }
        Update: {
          asset_id?: string | null
          created_at?: string
          duration_s?: number | null
          error?: string | null
          playback_id?: string | null
          state?: Database["public"]["Enums"]["video_state"]
          updated_at?: string
          upload_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "video_uploads_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "video_uploads_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      public_profiles: {
        Row: {
          avatar_url: string | null
          city_id: number | null
          created_at: string | null
          display_name: string | null
          id: string | null
          role: Database["public"]["Enums"]["user_role"] | null
          username: string | null
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          city_id?: number | null
          created_at?: string | null
          display_name?: string | null
          id?: string | null
          role?: Database["public"]["Enums"]["user_role"] | null
          username?: string | null
        }
        Update: {
          avatar_url?: string | null
          city_id?: number | null
          created_at?: string | null
          display_name?: string | null
          id?: string | null
          role?: Database["public"]["Enums"]["user_role"] | null
          username?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_city_id_fkey"
            columns: ["city_id"]
            isOneToOne: false
            referencedRelation: "cities"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      admin_add_keyword: {
        Args: { p_severity: string; p_term: string }
        Returns: number
      }
      admin_add_note: {
        Args: { p_text: string; p_user_id: string }
        Returns: undefined
      }
      admin_announce: {
        Args: {
          p_audience: string
          p_banner_days?: number
          p_body: string
          p_open?: string
          p_title: string
          p_zone: string
        }
        Returns: number
      }
      admin_announcements: {
        Args: Record<PropertyKey, never>
        Returns: {
          audience: string
          banner_until: string
          body: string
          created_at: string
          dismissed: number
          id: string
          open: string
          recipients: number
          sent_by_name: string
          title: string
          zone: string
          zone_label: string
        }[]
      }
      admin_audience_count: {
        Args: { p_audience: string; p_zone?: string }
        Returns: number
      }
      admin_categories: {
        Args: Record<PropertyKey, never>
        Returns: {
          icon: string
          id: number
          is_active: boolean
          label: string
          posts: number
          slug: string
          sort_order: number
        }[]
      }
      admin_end_banner: { Args: { p_id: string }; Returns: undefined }
      admin_end_plus: { Args: { p_user_id: string }; Returns: undefined }
      admin_find_users: {
        Args: { p_query: string }
        Returns: {
          avatar_url: string
          city_name: string
          display_name: string
          id: string
          is_admin: boolean
          is_moderator: boolean
          username: string
        }[]
      }
      admin_give_credits: {
        Args: { p_amount: number; p_note?: string; p_user_id: string }
        Returns: undefined
      }
      admin_end_sponsorship: { Args: { p_user_id: string }; Returns: undefined }
      admin_grant_plus: {
        Args: { p_days: number; p_note?: string; p_user_id: string }
        Returns: string
      }
      admin_grant_sponsorship: {
        Args: { p_days: number; p_user_id: string }
        Returns: string
      }
      admin_shop_sponsorship: { Args: { p_user_id: string }; Returns: Json }
      my_sponsorship: {
        Args: Record<PropertyKey, never>
        Returns: {
          city_name: string
          ends_at: string
          id: string
          new_followers: number
          starts_at: string
          views: number
          visits: number
        }[]
      }
      record_sponsor_event: {
        Args: { p_id: string; p_kind: string }
        Returns: undefined
      }
      sponsored_shop: {
        Args: { p_city_id?: number; p_lat?: number; p_lng?: number }
        Returns: {
          avatar_url: string | null
          city_name: string
          covers: Json
          distance_km: number | null
          following: boolean
          id: string
          name: string
          owner_id: string
          rating_avg: number | null
          rating_count: number
          slug: string
          sponsorship_id: string
          tagline: string | null
          theme: string
        }[]
      }
      admin_keywords: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          id: number
          severity: string
          term: string
        }[]
      }
      admin_message_user: {
        Args: {
          p_body: string
          p_open?: string
          p_title: string
          p_user_id: string
        }
        Returns: undefined
      }
      admin_overview: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_remove_keyword: { Args: { p_id: number }; Returns: undefined }
      admin_remove_moderator: {
        Args: { p_user_id: string }
        Returns: undefined
      }
      admin_sanction: {
        Args: {
          p_action: string
          p_days?: number
          p_reason: string
          p_user_id: string
        }
        Returns: undefined
      }
      admin_save_category: {
        Args: {
          p_id: number
          p_is_active?: boolean
          p_label: string
          p_sort_order?: number
        }
        Returns: number
      }
      admin_search_stats: {
        Args: { p_days?: number }
        Returns: { query: string; searches: number; no_result: number; last_at: string }[]
      }
      admin_set_moderator: {
        Args: {
          p_scope: Database["public"]["Enums"]["moderation_scope"]
          p_user_id: string
          p_zone?: string
        }
        Returns: undefined
      }
      admin_settings: {
        Args: Record<PropertyKey, never>
        Returns: {
          description: string
          key: string
          updated_at: string
          value: Json
        }[]
      }
      admin_team: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_unsuspend: {
        Args: { p_reason?: string; p_user_id: string }
        Returns: undefined
      }
      admin_update_setting: {
        Args: { p_key: string; p_value: Json }
        Returns: undefined
      }
      admin_user_counts: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_user_detail: { Args: { p_user_id: string }; Returns: Json }
      admin_users: {
        Args: { p_filter?: string; p_offset?: number; p_query?: string }
        Returns: {
          avatar_url: string
          city_name: string
          created_at: string
          display_name: string
          id: string
          is_admin: boolean
          is_moderator: boolean
          phone_verified: boolean
          plus_until: string
          shop_name: string
          shop_slug: string
          shop_status: string
          suspended_until: string
          username: string
        }[]
      }
      appeal_action: {
        Args: { p_action_id: string; p_text: string }
        Returns: undefined
      }
      apply_referral: { Args: { p_code: string }; Returns: undefined }
      auth_hook_add_claims: { Args: { event: Json }; Returns: Json }
      block_user: { Args: { p_user_id: string }; Returns: undefined }
      cancel_account_deletion: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      complete_profile: {
        Args: {
          p_avatar_url?: string
          p_city_id: number
          p_display_name: string
          p_username: string
        }
        Returns: undefined
      }
      create_post: { Args: { p: Json }; Returns: string }
      current_announcement: {
        Args: Record<PropertyKey, never>
        Returns: {
          body: string
          id: string
          open: string
          title: string
        }[]
      }
      decide_appeal: {
        Args: {
          p_action_id: string
          p_note?: string
          p_verdict: Database["public"]["Enums"]["appeal_status"]
        }
        Returns: undefined
      }
      delete_post: { Args: { p_post_id: string }; Returns: undefined }
      delete_review: { Args: { p_review_id: string }; Returns: undefined }
      dismiss_announcement: { Args: { p_id: string }; Returns: undefined }
      drops_today: {
        Args: Record<PropertyKey, never>
        Returns: {
          avatar_url: string
          latest_post_id: string
          name: string
          posts_today: number
          shop_id: string
          slug: string
        }[]
      }
      export_my_data: { Args: Record<PropertyKey, never>; Returns: Json }
      feed: {
        Args: {
          p_anchor?: string
          p_city_id?: number
          p_cursor_id?: string
          p_cursor_ts?: string
          p_lat?: number
          p_limit?: number
          p_lng?: number
          p_radius_km?: number
          p_tab?: string
        }
        Returns: {
          author_id: string
          category_id: number
          city_id: number
          city_name: string
          delivery: string
          delivery_free: boolean
          department: string
          description: string
          distance_km: number
          following: boolean
          hashtags: string[]
          id: string
          liked: boolean
          likes_count: number
          media: Json
          price_cents: number
          price_mode: Database["public"]["Enums"]["price_mode"]
          published_at: string
          rank_ts: string
          saved: boolean
          saves_count: number
          shop_avatar_url: string
          shop_id: string
          shop_is_founder: boolean
          shop_name: string
          shop_slug: string
          status: Database["public"]["Enums"]["post_status"]
          title: string
          type: Database["public"]["Enums"]["post_type"]
        }[]
      }
      find_shops: {
        Args: {
          p_category_id?: number
          p_city_id?: number
          p_lat?: number
          p_limit?: number
          p_lng?: number
          p_query?: string
          p_radius_km?: number
          p_type?: Database["public"]["Enums"]["post_type"]
          p_types?: Database["public"]["Enums"]["post_type"][]
          p_network?: string
          p_kind?: string
          p_open_now?: boolean
        }
        Returns: {
          avatar_url: string
          bio: string
          city_name: string
          delivery: string
          delivery_free: boolean
          department: string
          distance_km: number
          followers_count: number
          following: boolean
          id: string
          is_founder: boolean
          name: string
          offer_types: Database["public"]["Enums"]["post_type"][]
          owner_id: string
          posts_count: number
          rating_avg: number
          rating_count: number
          slug: string
          specialties: number[]
          kinds: string[]
          networks: string[]
          previews: string[]
        }[]
      }
      get_my_profile: {
        Args: Record<PropertyKey, never>
        Returns: {
          active_mode: Database["public"]["Enums"]["active_mode"]
          avatar_url: string | null
          city_id: number | null
          created_at: string
          deleted_at: string | null
          display_name: string
          id: string
          is_admin: boolean
          is_moderator: boolean
          location: unknown
          moderation_scope:
            | Database["public"]["Enums"]["moderation_scope"]
            | null
          moderation_zone: string | null
          phone_verified: boolean
          referral_code: string
          referred_by: string | null
          role: Database["public"]["Enums"]["user_role"]
          suspended_until: string | null
          terms_accepted_at: string | null
          updated_at: string
          username: string
        }[]
        SetofOptions: {
          from: "*"
          to: "profiles"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_post_allowance: {
        Args: Record<PropertyKey, never>
        Returns: {
          can_post: boolean
          credits: number
          free_daily: number
          has_bizzplus: boolean
          next_reset: string
          used_today: number
        }[]
      }
      home_featured: {
        Args: {
          p_city_id?: number
          p_lat?: number
          p_limit?: number
          p_lng?: number
          p_radius_km?: number
        }
        Returns: {
          avatar_url: string
          category_label: string
          category_slug: string
          city_name: string
          covers: Json
          distance_km: number
          followers_count: number
          following: boolean
          id: string
          is_founder: boolean
          name: string
          rank: number
          rating_avg: number
          rating_count: number
          slug: string
        }[]
      }
      is_shop_slug_available: { Args: { p_slug: string }; Returns: boolean }
      is_username_available: { Args: { p_username: string }; Returns: boolean }
      log_search: {
        Args: { p_query: string; p_category_id?: number; p_city_id?: number; p_results?: number }
        Returns: undefined
      }
      link_checks_due: {
        Args: { p_limit?: number }
        Returns: {
          host: string
          needs_age: boolean
          shop_id: string
          site: string
          url: string
        }[]
      }
      link_record_check: {
        Args: { p: Json; p_shop_id: string; p_url: string }
        Returns: Database["public"]["Enums"]["link_status"]
      }
      mark_conversation_read: {
        Args: { p_conversation_id: string }
        Returns: undefined
      }
      moderate: {
        Args: {
          p_action: Database["public"]["Enums"]["moderation_action_kind"]
          p_days?: number
          p_reason?: string
          p_report_id: string
        }
        Returns: string
      }
      moderation_history: { Args: Record<PropertyKey, never>; Returns: Json }
      moderation_link_queue: { Args: Record<PropertyKey, never>; Returns: Json }
      moderation_queue: { Args: Record<PropertyKey, never>; Returns: Json }
      moderation_review_queue: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      my_blocked_users: {
        Args: Record<PropertyKey, never>
        Returns: {
          avatar_url: string
          blocked_at: string
          display_name: string
          shop_name: string
          user_id: string
          username: string
        }[]
      }
      my_conversations: {
        Args: { p_as: string; p_id?: string }
        Returns: {
          client_avatar_url: string
          client_id: string
          client_name: string
          client_username: string
          id: string
          is_request_pending: boolean
          last_message_at: string
          last_message_kind: Database["public"]["Enums"]["message_kind"]
          last_message_preview: string
          last_post_id: string
          last_post_title: string
          last_sender_id: string
          shop_avatar_url: string
          shop_id: string
          shop_name: string
          shop_owner_id: string
          shop_slug: string
          unread: number
        }[]
      }
      my_referral: { Args: Record<PropertyKey, never>; Returns: Json }
      nearest_city: {
        Args: { p_lat: number; p_lng: number }
        Returns: {
          department: string
          district: number | null
          id: number
          insee_code: string
          location: unknown
          name: string
          parent_id: number | null
          population: number | null
          postal_codes: string[]
          region: string | null
          slug: string
        }[]
        SetofOptions: {
          from: "*"
          to: "cities"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      open_shop: {
        Args: {
          p_bio?: string
          p_city_id?: number
          p_instagram?: string
          p_name: string
          p_offer_types?: Database["public"]["Enums"]["post_type"][]
          p_snapchat?: string
          p_tiktok?: string
          p_whatsapp?: string
        }
        Returns: string
      }
      open_shop_link: { Args: { p_shop_id: string }; Returns: string }
      post_stats: { Args: { p_post_id: string }; Returns: Json }
      record_views: { Args: { p_post_ids: string[] }; Returns: undefined }
      register_device_token: {
        Args: { p_platform: string; p_token: string }
        Returns: undefined
      }
      renew_post: { Args: { p_post_id: string }; Returns: undefined }
      report_shop_link: {
        Args: { p_details?: string; p_shop_id: string }
        Returns: undefined
      }
      rename_shop: { Args: { p_slug: string }; Returns: string }
      reply_to_review: { Args: { p_body: string; p_review_id: string }; Returns: undefined }
      report_target: {
        Args: {
          p_details?: string
          p_reason: Database["public"]["Enums"]["report_reason"]
          p_target_id: string
          p_target_type: Database["public"]["Enums"]["report_target"]
        }
        Returns: string
      }
      request_account_deletion: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      revert_moderation: {
        Args: { p_action_id: string; p_reason: string }
        Returns: string
      }
      review_post: {
        Args: { p_approve: boolean; p_post_id: string; p_reason?: string }
        Returns: undefined
      }
      review_shop_link: {
        Args: { p_approve: boolean; p_reason?: string; p_shop_id: string }
        Returns: undefined
      }
      review_status: { Args: { p_shop_id: string }; Returns: Json }
      save_review: {
        Args: { p_body?: string; p_rating: number; p_shop_id: string }
        Returns: string
      }
      save_shop_style: {
        Args: { p_style: Json; p_theme: string }
        Returns: Json
      }
      search_category_counts: {
        Args: {
          p_city_id?: number
          p_lat?: number
          p_lng?: number
          p_radius_km?: number
          p_types?: Database["public"]["Enums"]["post_type"][]
        }
        Returns: {
          category_id: number
          n: number
        }[]
      }
      search_corrected: { Args: { p_query: string }; Returns: string }
      search_cities: {
        Args: { max_results?: number; q: string }
        Returns: {
          department: string
          district: number | null
          id: number
          insee_code: string
          location: unknown
          name: string
          parent_id: number | null
          population: number | null
          postal_codes: string[]
          region: string | null
          slug: string
        }[]
        SetofOptions: {
          from: "*"
          to: "cities"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      search_posts: {
        Args: {
          p_audience?: Database["public"]["Enums"]["audience"]
          p_network?: string
          p_kind?: string
          p_open_now?: boolean
          p_category_id?: number
          p_city_id?: number
          p_delivery?: boolean
          p_lat?: number
          p_limit?: number
          p_lng?: number
          p_min_rating?: number
          p_offset?: number
          p_price_max?: number
          p_price_min?: number
          p_query?: string
          p_radius_km?: number
          p_since_hours?: number
          p_sort?: string
          p_subcategory_id?: number
          p_type?: Database["public"]["Enums"]["post_type"]
          p_types?: Database["public"]["Enums"]["post_type"][]
        }
        Returns: {
          author_id: string
          category_id: number
          city_id: number
          city_name: string
          delivery: string
          delivery_free: boolean
          department: string
          description: string
          distance_km: number
          following: boolean
          hashtags: string[]
          id: string
          liked: boolean
          likes_count: number
          media: Json
          price_cents: number
          price_mode: Database["public"]["Enums"]["price_mode"]
          published_at: string
          rank_ts: string
          saved: boolean
          saves_count: number
          shop_avatar_url: string
          shop_id: string
          shop_is_founder: boolean
          shop_name: string
          shop_slug: string
          status: Database["public"]["Enums"]["post_status"]
          title: string
          total_count: number
          type: Database["public"]["Enums"]["post_type"]
        }[]
      }
      search_suggest: {
        Args: {
          p_query: string
          p_types?: Database["public"]["Enums"]["post_type"][]
        }
        Returns: {
          category_id: number
          label: string
          n: number
        }[]
      }
      search_trends: {
        Args: {
          p_city_id?: number
          p_lat?: number
          p_limit?: number
          p_lng?: number
          p_radius_km?: number
          p_types?: Database["public"]["Enums"]["post_type"][]
        }
        Returns: {
          n: number
          tag: string
        }[]
      }
      seller_dashboard: { Args: Record<PropertyKey, never>; Returns: Json }
      send_message: {
        Args: {
          p_body?: string
          p_conversation_id: string
          p_media_path?: string
        }
        Returns: {
          body: string | null
          conversation_id: string
          created_at: string
          id: string
          kind: Database["public"]["Enums"]["message_kind"]
          media_path: string | null
          post_id: string | null
          read_at: string | null
          sender_id: string
          visibility: Database["public"]["Enums"]["visibility"]
        }
        SetofOptions: {
          from: "*"
          to: "messages"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_active_mode: {
        Args: { p_mode: Database["public"]["Enums"]["active_mode"] }
        Returns: undefined
      }
      set_shop_link: { Args: { p_url: string }; Returns: Json }
      shop_past_posts: {
        Args: { p_shop_id: string }
        Returns: {
          cover_path: string | null
          id: string
          price_cents: number | null
          price_mode: Database["public"]["Enums"]["price_mode"]
          published_at: string
          title: string
          type: Database["public"]["Enums"]["post_type"]
        }[]
      }
      shop_reviews: {
        Args: { p_limit?: number; p_offset?: number; p_shop_id: string }
        Returns: {
          author_avatar: string
          author_id: string
          author_name: string
          body: string
          created_at: string
          id: string
          mine: boolean
          rating: number
          replied_at: string | null
          reply: string | null
        }[]
      }
      showcase_allowance: {
        Args: Record<PropertyKey, never>
        Returns: {
          max_items: number
          used: number
        }[]
      }
      start_conversation: {
        Args: {
          p_body?: string
          p_kind?: Database["public"]["Enums"]["message_kind"]
          p_post_id?: string
          p_shop_id: string
        }
        Returns: string
      }
      storage_trash_claim: {
        Args: { p_limit?: number }
        Returns: {
          bucket: string
          name: string
        }[]
      }
      storage_trash_done: {
        Args: {
          p_bucket: string
          p_error?: string
          p_name: string
          p_ok: boolean
        }
        Returns: undefined
      }
      top_shops: {
        Args: {
          p_city_id?: number
          p_lat?: number
          p_limit?: number
          p_lng?: number
          p_radius_km?: number
        }
        Returns: {
          avatar_url: string
          city_name: string
          cover_url: string
          department: string
          distance_km: number
          followers_count: number
          following: boolean
          id: string
          is_founder: boolean
          name: string
          new_followers: number
          owner_id: string
          posts_count: number
          rank: number
          rating_avg: number
          rating_count: number
          slug: string
          tagline: string
          theme: string
        }[]
      }
      unblock_user: { Args: { p_user_id: string }; Returns: undefined }
      unread_counts: {
        Args: Record<PropertyKey, never>
        Returns: {
          as_client: number
          as_seller: number
        }[]
      }
      update_post: { Args: { p: Json; p_post_id: string }; Returns: undefined }
      video_event: {
        Args: {
          p_asset_id: string
          p_duration?: number
          p_error?: string
          p_playback_id: string
          p_state: Database["public"]["Enums"]["video_state"]
          p_upload_id: string
        }
        Returns: boolean
      }
      video_orphans_mark: { Args: { p_assets: Json }; Returns: number }
      video_settings: { Args: Record<PropertyKey, never>; Returns: Json }
      video_trash_claim: { Args: { p_limit?: number }; Returns: string[] }
      video_trash_done: {
        Args: { p_asset_id: string; p_error?: string; p_ok: boolean }
        Returns: undefined
      }
    }
    Enums: {
      active_mode: "client" | "seller"
      appeal_status: "none" | "appealed" | "upheld" | "overturned"
      audience: "women" | "men" | "unisex"
      boost_kind: "bump" | "featured_24h"
      boost_source: "paid" | "bizzplus_weekly"
      credit_source: "pack" | "referral" | "founder" | "admin" | "compensation"
      link_status: "pending" | "ok" | "review" | "broken" | "blocked"
      media_kind: "image" | "video"
      message_kind: "text" | "image" | "availability_request" | "system"
      moderation_action_kind:
        | "ignore"
        | "hide_post"
        | "unhide_post"
        | "remove_post"
        | "suspend_shop"
        | "unsuspend_shop"
        | "warn"
        | "delete_message"
        | "hide_review"
      moderation_scope: "all" | "department" | "city"
      notification_kind:
        | "message"
        | "follow"
        | "like"
        | "availability_request"
        | "search_alert"
        | "moderation"
        | "referral"
        | "system"
      post_status: "available" | "reserved" | "sold" | "expired"
      post_type: "object" | "service" | "creation" | "rental"
      price_mode: "fixed" | "on_quote"
      purchase_kind: "pack" | "subscription" | "boost"
      report_reason:
        | "forbidden_item"
        | "counterfeit"
        | "scam"
        | "adult"
        | "harassment"
        | "spam"
        | "wrong_category"
        | "other"
      report_status: "open" | "handled"
      report_target: "post" | "shop" | "message" | "review"
      shop_status: "active" | "hidden" | "suspended"
      store: "app_store" | "play_store"
      subscription_status:
        | "active"
        | "grace_period"
        | "billing_issue"
        | "cancelled"
        | "expired"
      user_role: "client" | "seller"
      video_state: "uploading" | "processing" | "ready" | "errored"
      visibility:
        | "visible"
        | "hidden_by_moderation"
        | "removed"
        | "pending_review"
        | "rejected"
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
    Enums: {
      active_mode: ["client", "seller"],
      appeal_status: ["none", "appealed", "upheld", "overturned"],
      audience: ["women", "men", "unisex"],
      boost_kind: ["bump", "featured_24h"],
      boost_source: ["paid", "bizzplus_weekly"],
      credit_source: ["pack", "referral", "founder", "admin", "compensation"],
      link_status: ["pending", "ok", "review", "broken", "blocked"],
      media_kind: ["image", "video"],
      message_kind: ["text", "image", "availability_request", "system"],
      moderation_action_kind: [
        "ignore",
        "hide_post",
        "unhide_post",
        "remove_post",
        "suspend_shop",
        "unsuspend_shop",
        "warn",
        "delete_message",
        "hide_review",
      ],
      moderation_scope: ["all", "department", "city"],
      notification_kind: [
        "message",
        "follow",
        "like",
        "availability_request",
        "search_alert",
        "moderation",
        "referral",
        "system",
      ],
      post_status: ["available", "reserved", "sold", "expired"],
      post_type: ["object", "service", "creation", "rental"],
      price_mode: ["fixed", "on_quote"],
      purchase_kind: ["pack", "subscription", "boost"],
      report_reason: [
        "forbidden_item",
        "counterfeit",
        "scam",
        "adult",
        "harassment",
        "spam",
        "wrong_category",
        "other",
      ],
      report_status: ["open", "handled"],
      report_target: ["post", "shop", "message", "review"],
      shop_status: ["active", "hidden", "suspended"],
      store: ["app_store", "play_store"],
      subscription_status: [
        "active",
        "grace_period",
        "billing_issue",
        "cancelled",
        "expired",
      ],
      user_role: ["client", "seller"],
      video_state: ["uploading", "processing", "ready", "errored"],
      visibility: [
        "visible",
        "hidden_by_moderation",
        "removed",
        "pending_review",
        "rejected",
      ],
    },
  },
} as const

// Convenience aliases used across the app.
export type UserRole = Enums<"user_role">
export type ActiveMode = Enums<"active_mode">
export type ModerationScope = Enums<"moderation_scope">
export type PostType = Enums<"post_type">
export type PostStatus = Enums<"post_status">
export type PriceMode = Enums<"price_mode">
export type Profile = Tables<"profiles">
export type PublicProfile = Tables<"public_profiles">
export type Shop = Tables<"shops">
export type City = Tables<"cities">
export type Category = Tables<"categories">
export type Post = Tables<"posts">
export type PostMedia = Tables<"post_media">
export type SearchAlert = Tables<"search_alerts">
export type Message = Tables<"messages">
export type AppNotification = Tables<"notifications">
export type MessageKind = Enums<"message_kind">
export type Audience = Enums<"audience">
