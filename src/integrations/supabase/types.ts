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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      auction_sponsors: {
        Row: {
          auction_id: string
          created_at: string
          id: string
          image_path: string
          name: string
          position: number
          tier: string
        }
        ComputedFields: never
        Insert: {
          auction_id: string
          created_at?: string
          id?: string
          image_path: string
          name?: string
          position?: number
          tier?: string
        }
        Update: {
          auction_id?: string
          created_at?: string
          id?: string
          image_path?: string
          name?: string
          position?: number
          tier?: string
        }
        Relationships: []
      }
      auctions: {
        Row: {
          created_at: string
          current_player_id: string | null
          host_id: string
          id: string
          join_code: string
          name: string
          pause_offset_ms: number
          paused: boolean
          paused_at: string | null
          status: string
          bid_increment: number
          countdown_seconds: number
          squad_size: number
          default_purse: number
          bid_cooldown_ms: number
          marquee_price: number
          rev: number
          last_bid_at: string | null
          lot_round: number
          lot_deadline: string | null
          lot_remaining_ms: number | null
          current_bid: number | null
          current_bidder: string | null
          last_result: Json | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          current_player_id?: string | null
          host_id: string
          id?: string
          join_code?: string
          name: string
          pause_offset_ms?: number
          paused?: boolean
          paused_at?: string | null
          status?: string
          bid_increment?: number
          countdown_seconds?: number
          squad_size?: number
          default_purse?: number
          bid_cooldown_ms?: number
          marquee_price?: number
          rev?: number
          last_bid_at?: string | null
          lot_round?: number
          lot_deadline?: string | null
          lot_remaining_ms?: number | null
          current_bid?: number | null
          current_bidder?: string | null
          last_result?: Json | null
        }
        Update: {
          created_at?: string
          current_player_id?: string | null
          host_id?: string
          id?: string
          join_code?: string
          name?: string
          pause_offset_ms?: number
          paused?: boolean
          paused_at?: string | null
          status?: string
          bid_increment?: number
          countdown_seconds?: number
          squad_size?: number
          default_purse?: number
          bid_cooldown_ms?: number
          marquee_price?: number
          rev?: number
          last_bid_at?: string | null
          lot_round?: number
          lot_deadline?: string | null
          lot_remaining_ms?: number | null
          current_bid?: number | null
          current_bidder?: string | null
          last_result?: Json | null
        }
        Relationships: []
      }
      bids: {
        Row: {
          amount: number
          auction_id: string
          created_at: string
          id: string
          player_id: string
          user_id: string
          lot_round: number
        }
        ComputedFields: never
        Insert: {
          amount: number
          auction_id: string
          created_at?: string
          id?: string
          player_id: string
          user_id: string
          lot_round?: number
        }
        Update: {
          amount?: number
          auction_id?: string
          created_at?: string
          id?: string
          player_id?: string
          user_id?: string
          lot_round?: number
        }
        Relationships: [
          {
            foreignKeyName: "bids_auction_id_fkey"
            columns: ["auction_id"]
            isOneToOne: false
            referencedRelation: "auctions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bids_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      participants: {
        Row: {
          approved: boolean
          auction_id: string
          id: string
          joined_at: string
          user_id: string
          wallet: number
          display_name: string | null
        }
        ComputedFields: never
        Insert: {
          approved?: boolean
          auction_id: string
          id?: string
          joined_at?: string
          user_id: string
          wallet?: number
          display_name?: string | null
        }
        Update: {
          approved?: boolean
          auction_id?: string
          id?: string
          joined_at?: string
          user_id?: string
          wallet?: number
          display_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "participants_auction_id_fkey"
            columns: ["auction_id"]
            isOneToOne: false
            referencedRelation: "auctions"
            referencedColumns: ["id"]
          },
        ]
      }
      players: {
        Row: {
          auction_id: string
          base_price: number
          created_at: string
          id: string
          max_price: number
          name: string
          position: number
          reschedule_count: number
          sold_price: number | null
          sold_to: string | null
          status: string
          details: Json
          skip_count: number
          appearances: number
          needs_reprice: boolean
        }
        ComputedFields: never
        Insert: {
          auction_id: string
          base_price: number
          created_at?: string
          id?: string
          max_price: number
          name: string
          position: number
          reschedule_count?: number
          sold_price?: number | null
          sold_to?: string | null
          status?: string
          details?: Json
          skip_count?: number
          appearances?: number
          needs_reprice?: boolean
        }
        Update: {
          auction_id?: string
          base_price?: number
          created_at?: string
          id?: string
          max_price?: number
          name?: string
          position?: number
          reschedule_count?: number
          sold_price?: number | null
          sold_to?: string | null
          status?: string
          details?: Json
          skip_count?: number
          appearances?: number
          needs_reprice?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "players_auction_id_fkey"
            columns: ["auction_id"]
            isOneToOne: false
            referencedRelation: "auctions"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string
          id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name: string
          id: string
        }
        Update: {
          created_at?: string
          display_name?: string
          id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      get_server_time: { Args: Record<PropertyKey, never>; Returns: string }
      is_any_participant: { Args: { _auction_id: string }; Returns: boolean }
      is_host: { Args: { _auction_id: string }; Returns: boolean }
      is_participant: { Args: { _auction_id: string }; Returns: boolean }
      lookup_auction_by_code: {
        Args: { _code: string }
        Returns: {
          host_id: string
          id: string
          join_code: string
          name: string
          status: string
        }[]
      }
      toggle_pause: {
        Args: { _auction_id: string; _pause: boolean }
        Returns: undefined
      }
      delete_player: { Args: { _player_id: string }; Returns: undefined }
      finalize_lot: {
        Args: { _auction_id: string; _lot_round?: number }
        Returns: Json
      }
      import_players: {
        Args: { _auction_id: string; _replace?: boolean; _rows: Json }
        Returns: number
      }
      place_bid: {
        Args: { _auction_id: string; _expected?: number; _player_id: string }
        Returns: Json
      }
      release_player: { Args: { _player_id: string }; Returns: Json }
      restore_player: { Args: { _player_id: string }; Returns: undefined }
      sell_now: { Args: { _auction_id: string }; Returns: Json }
      set_captain_purse: {
        Args: { _participant_id: string; _wallet: number }
        Returns: undefined
      }
      skip_player: { Args: { _auction_id: string }; Returns: Json }
      sort_players_alphabetically: {
        Args: { _auction_id: string }
        Returns: undefined
      }
      start_auction: { Args: { _auction_id: string }; Returns: undefined }
      update_auction_settings: {
        Args: {
          _auction_id: string
          _bid_increment: number
          _countdown_seconds: number
          _default_purse: number
          _bid_cooldown_ms: number
          _marquee_price: number
          _squad_size: number
        }
        Returns: undefined
      }
      update_player: {
        Args: {
          _base_price: number
          _details?: Json
          _max_price: number
          _name: string
          _player_id: string
        }
        Returns: undefined
      }
      reset_lot: { Args: { _auction_id: string }; Returns: undefined }
      assign_player: {
        Args: { _captain: string; _player_id: string; _price: number }
        Returns: Json
      }
      withdraw_player: { Args: { _player_id: string }; Returns: undefined }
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
