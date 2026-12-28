
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "companies": {
                  Row: {
                    "active": boolean,"created_at": string,"id": string,"name": string,"tag_required": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"created_at"?: string,"id"?: string,"name": string,"tag_required"?: boolean
                  }
                  Update: {
                    "active"?: boolean,"created_at"?: string,"id"?: string,"name"?: string,"tag_required"?: boolean
                  }
                  Relationships: [
                    
                  ]
                },"employees": {
                  Row: {
                    "active": boolean,"company_id": string,"created_at": string,"email": string | null,"id": string,"name": string,"role": Database["public"]['Enums']["employee_role"],"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"company_id": string,"created_at"?: string,"email"?: string | null,"id"?: string,"name": string,"role"?: Database["public"]['Enums']["employee_role"],"user_id"?: string | null
                  }
                  Update: {
                    "active"?: boolean,"company_id"?: string,"created_at"?: string,"email"?: string | null,"id"?: string,"name"?: string,"role"?: Database["public"]['Enums']["employee_role"],"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "employees_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"events": {
                  Row: {
                    "company_id": string,"created_by": string,"employee_id": string,"id": string,"occurred_at": string,"reason": string | null,"recorded_at": string,"replaces_id": string | null,"source": Database["public"]['Enums']["event_source"],"store_id": string,"type": Database["public"]['Enums']["event_type"],"voided": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"created_by": string,"employee_id": string,"id"?: string,"occurred_at": string,"reason"?: string | null,"recorded_at"?: string,"replaces_id"?: string | null,"source": Database["public"]['Enums']["event_source"],"store_id": string,"type": Database["public"]['Enums']["event_type"],"voided"?: boolean
                  }
                  Update: {
                    "company_id"?: string,"created_by"?: string,"employee_id"?: string,"id"?: string,"occurred_at"?: string,"reason"?: string | null,"recorded_at"?: string,"replaces_id"?: string | null,"source"?: Database["public"]['Enums']["event_source"],"store_id"?: string,"type"?: Database["public"]['Enums']["event_type"],"voided"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "events_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "events_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "events_employee_id_company_id_fkey"
      columns: ["employee_id","company_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id","company_id"]
    },{
      foreignKeyName: "events_replaces_id_fkey"
      columns: ["replaces_id"]
isOneToOne: true
      referencedRelation: "event_log"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "events_replaces_id_fkey"
      columns: ["replaces_id"]
isOneToOne: true
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "events_store_id_company_id_fkey"
      columns: ["store_id","company_id"]
isOneToOne: false
      referencedRelation: "stores"
      referencedColumns: ["id","company_id"]
    }
                  ]
                },"google_connections": {
                  Row: {
                    "account": string | null,"company_id": string,"connected_at": string,"folder_id": string,"last_backup_at": string | null,"last_error": string | null,"refresh_token": string,"sheet_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account"?: string | null,"company_id": string,"connected_at"?: string,"folder_id": string,"last_backup_at"?: string | null,"last_error"?: string | null,"refresh_token": string,"sheet_id": string
                  }
                  Update: {
                    "account"?: string | null,"company_id"?: string,"connected_at"?: string,"folder_id"?: string,"last_backup_at"?: string | null,"last_error"?: string | null,"refresh_token"?: string,"sheet_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "google_connections_company_id_fkey"
      columns: ["company_id"]
isOneToOne: true
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"invites": {
                  Row: {
                    "created_at": string,"employee_id": string,"expires_at": string,"token_hash": string,"used_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"employee_id": string,"expires_at": string,"token_hash": string,"used_at"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"employee_id"?: string,"expires_at"?: string,"token_hash"?: string,"used_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "invites_employee_id_fkey"
      columns: ["employee_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    }
                  ]
                },"platform_admins": {
                  Row: {
                    "created_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"reminders": {
                  Row: {
                    "sent_at": string,"start_event_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "sent_at"?: string,"start_event_id": string
                  }
                  Update: {
                    "sent_at"?: string,"start_event_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "reminders_start_event_id_fkey"
      columns: ["start_event_id"]
isOneToOne: true
      referencedRelation: "event_log"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reminders_start_event_id_fkey"
      columns: ["start_event_id"]
isOneToOne: true
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"rosters": {
                  Row: {
                    "employee_id": string,"id": string,"planned_end": string | null,"planned_start": string | null,"valid_from": string,"weekday": number
                  }
                  ComputedFields: never
                  Insert: {
                    "employee_id": string,"id"?: string,"planned_end"?: string | null,"planned_start"?: string | null,"valid_from": string,"weekday": number
                  }
                  Update: {
                    "employee_id"?: string,"id"?: string,"planned_end"?: string | null,"planned_start"?: string | null,"valid_from"?: string,"weekday"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "rosters_employee_id_fkey"
      columns: ["employee_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    }
                  ]
                },"sheet_outbox": {
                  Row: {
                    "attempts": number,"claimed_at": string | null,"company_id": string,"event_id": string,"last_error": string | null,"synced_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"claimed_at"?: string | null,"company_id": string,"event_id": string,"last_error"?: string | null,"synced_at"?: string | null
                  }
                  Update: {
                    "attempts"?: number,"claimed_at"?: string | null,"company_id"?: string,"event_id"?: string,"last_error"?: string | null,"synced_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "sheet_outbox_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sheet_outbox_event_id_fkey"
      columns: ["event_id"]
isOneToOne: true
      referencedRelation: "event_log"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sheet_outbox_event_id_fkey"
      columns: ["event_id"]
isOneToOne: true
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"stores": {
                  Row: {
                    "company_id": string,"created_at": string,"id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"created_at"?: string,"id"?: string,"name": string
                  }
                  Update: {
                    "company_id"?: string,"created_at"?: string,"id"?: string,"name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "stores_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"tags": {
                  Row: {
                    "created_at": string,"id": string,"last_counter": number,"store_id": string,"uid": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"last_counter"?: number,"store_id": string,"uid": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"last_counter"?: number,"store_id"?: string,"uid"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tags_store_id_fkey"
      columns: ["store_id"]
isOneToOne: false
      referencedRelation: "stores"
      referencedColumns: ["id"]
    }
                  ]
                },"taps": {
                  Row: {
                    "created_at": string,"employee_id": string,"expires_at": string,"id": string,"store_id": string,"used_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"employee_id": string,"expires_at"?: string,"id"?: string,"store_id": string,"used_at"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"employee_id"?: string,"expires_at"?: string,"id"?: string,"store_id"?: string,"used_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "taps_employee_id_fkey"
      columns: ["employee_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "taps_store_id_fkey"
      columns: ["store_id"]
isOneToOne: false
      referencedRelation: "stores"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "event_log": {
                  Row: {
                    "company_id": string,"created_by": string,"employee_id": string,"id": string,"occurred_at": string,"reason": string | null,"recorded_at": string,"replaces_id": string | null,"source": Database["public"]['Enums']["event_source"],"store_id": string,"superseded": boolean | null,"type": Database["public"]['Enums']["event_type"],"voided": boolean
                  }
                  ComputedFields: never
                  Insert: {
                           "company_id"?: string | null,"created_by"?: string | null,"employee_id"?: string | null,"id"?: string | null,"occurred_at"?: string | null,"reason"?: string | null,"recorded_at"?: string | null,"replaces_id"?: string | null,"source"?: Database["public"]['Enums']["event_source"] | null,"store_id"?: string | null,"superseded"?: never,"type"?: Database["public"]['Enums']["event_type"] | null,"voided"?: boolean | null
                         }
                        Update: {
                           "company_id"?: string | null,"created_by"?: string | null,"employee_id"?: string | null,"id"?: string | null,"occurred_at"?: string | null,"reason"?: string | null,"recorded_at"?: string | null,"replaces_id"?: string | null,"source"?: Database["public"]['Enums']["event_source"] | null,"store_id"?: string | null,"superseded"?: never,"type"?: Database["public"]['Enums']["event_type"] | null,"voided"?: boolean | null
                         }
                        Relationships: [
                    {
      foreignKeyName: "events_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "events_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "events_employee_id_company_id_fkey"
      columns: ["employee_id","company_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id","company_id"]
    },{
      foreignKeyName: "events_replaces_id_fkey"
      columns: ["replaces_id"]
isOneToOne: true
      referencedRelation: "event_log"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "events_replaces_id_fkey"
      columns: ["replaces_id"]
isOneToOne: true
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "events_store_id_company_id_fkey"
      columns: ["store_id","company_id"]
isOneToOne: false
      referencedRelation: "stores"
      referencedColumns: ["id","company_id"]
    }
                  ]
                }
          }
          Functions: {
            "admin_record_event":
{ Args: { "p_employee": string,"p_occurred_at": string,"p_reason": string,"p_replaces"?: string,"p_store": string,"p_type": Database["public"]['Enums']["event_type"],"p_voided"?: boolean }; Returns: string
                           },
"claim_sheet_rows":
{ Args: { "p_company": string,"p_limit"?: number }; Returns: string[]
                           },
"clock":
{ Args: { "p_tap": string,"p_type": Database["public"]['Enums']["event_type"] }; Returns: string
                           },
"clock_in_app":
{ Args: { "p_store"?: string,"p_type": Database["public"]['Enums']["event_type"] }; Returns: string
                           },
"create_company":
{ Args: { "p_boss": string,"p_name": string,"p_store": string }; Returns: string
                           },
"my_clock_state":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"platform_overview":
{ Args: Record<PropertyKey, never>; Returns: {
              "active": boolean,"bosses": Json,"created_at": string,"employees": number,"google_connected": boolean,"google_failing": boolean,"id": string,"last_clock": string,"name": string,"stores": number
            }[]
                           },
"register_tap":
{ Args: { "p_counter": number,"p_tag_uid": string,"p_test_store"?: string,"p_user": string }; Returns: string
                           }
          }
          Enums: {
            "employee_role": "employee"|"admin","event_source": "tag"|"admin"|"app","event_type": "start"|"break_start"|"break_end"|"stop"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "employee_role": ["employee", "admin"],"event_source": ["tag", "admin", "app"],"event_type": ["start", "break_start", "break_end", "stop"]
          }
        }
} as const
