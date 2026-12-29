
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
            "app_admins": {
                  Row: {
                    "user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "user_id": string
                  }
                  Update: {
                    "user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "app_admins_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"app_config": {
                  Row: {
                    "fake_now": string | null,"id": boolean,"test_mode": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "fake_now"?: string | null,"id"?: boolean,"test_mode"?: boolean
                  }
                  Update: {
                    "fake_now"?: string | null,"id"?: boolean,"test_mode"?: boolean
                  }
                  Relationships: [
                    
                  ]
                },"audit_log": {
                  Row: {
                    "action": string,"actor": string | null,"after": Json | null,"at": string,"before": Json | null,"id": number,"season_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor"?: string | null,"after"?: Json | null,"at"?: string,"before"?: Json | null,"id"?: never,"season_id"?: string | null
                  }
                  Update: {
                    "action"?: string,"actor"?: string | null,"after"?: Json | null,"at"?: string,"before"?: Json | null,"id"?: never,"season_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "audit_log_actor_fkey"
      columns: ["actor"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "audit_log_season_id_fkey"
      columns: ["season_id"]
isOneToOne: false
      referencedRelation: "player_games"
      referencedColumns: ["season_id"]
    },{
      foreignKeyName: "audit_log_season_id_fkey"
      columns: ["season_id"]
isOneToOne: false
      referencedRelation: "season_days"
      referencedColumns: ["season_id"]
    },{
      foreignKeyName: "audit_log_season_id_fkey"
      columns: ["season_id"]
isOneToOne: false
      referencedRelation: "seasons"
      referencedColumns: ["id"]
    }
                  ]
                },"byes": {
                  Row: {
                    "date": string,"season_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "date": string,"season_id": string,"user_id": string
                  }
                  Update: {
                    "date"?: string,"season_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "byes_season_id_fkey"
      columns: ["season_id"]
isOneToOne: false
      referencedRelation: "player_games"
      referencedColumns: ["season_id"]
    },{
      foreignKeyName: "byes_season_id_fkey"
      columns: ["season_id"]
isOneToOne: false
      referencedRelation: "season_days"
      referencedColumns: ["season_id"]
    },{
      foreignKeyName: "byes_season_id_fkey"
      columns: ["season_id"]
isOneToOne: false
      referencedRelation: "seasons"
      referencedColumns: ["id"]
    }
                  ]
                },"challenge_days": {
                  Row: {
                    "challenge_id": string,"crown": boolean,"date": string,"points": number,"steps": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "challenge_id": string,"crown"?: boolean,"date": string,"points": number,"steps": number,"user_id": string
                  }
                  Update: {
                    "challenge_id"?: string,"crown"?: boolean,"date"?: string,"points"?: number,"steps"?: number,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "challenge_days_challenge_id_fkey"
      columns: ["challenge_id"]
isOneToOne: false
      referencedRelation: "challenges"
      referencedColumns: ["id"]
    }
                  ]
                },"challenge_entries": {
                  Row: {
                    "challenge_id": string,"crowns": number,"home_tz": string | null,"left_on": string | null,"lives": number | null,"points": number,"rank": number | null,"status": string,"steps": number,"team": number | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "challenge_id": string,"crowns"?: number,"home_tz"?: string | null,"left_on"?: string | null,"lives"?: number | null,"points"?: number,"rank"?: number | null,"status"?: string,"steps"?: number,"team"?: number | null,"user_id": string
                  }
                  Update: {
                    "challenge_id"?: string,"crowns"?: number,"home_tz"?: string | null,"left_on"?: string | null,"lives"?: number | null,"points"?: number,"rank"?: number | null,"status"?: string,"steps"?: number,"team"?: number | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "challenge_entries_challenge_id_fkey"
      columns: ["challenge_id"]
isOneToOne: false
      referencedRelation: "challenges"
      referencedColumns: ["id"]
    }
                  ]
                },"challenges": {
                  Row: {
                    "config": NonNullable<Json>,"created_at": string,"creator_id": string | null,"crew_id": string,"end_date": string,"id": string,"rules": NonNullable<Json>,"season_id": string | null,"start_date": string,"status": string,"type": string,"winner": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "config"?: NonNullable<Json>,"created_at"?: string,"creator_id"?: string | null,"crew_id": string,"end_date": string,"id"?: string,"rules"?: NonNullable<Json>,"season_id"?: string | null,"start_date": string,"status"?: string,"type": string,"winner"?: string | null
                  }
                  Update: {
                    "config"?: NonNullable<Json>,"created_at"?: string,"creator_id"?: string | null,"crew_id"?: string,"end_date"?: string,"id"?: string,"rules"?: NonNullable<Json>,"season_id"?: string | null,"start_date"?: string,"status"?: string,"type"?: string,"winner"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "challenges_crew_id_fkey"
      columns: ["crew_id"]
isOneToOne: false
      referencedRelation: "crews"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "challenges_season_id_fkey"
      columns: ["season_id"]
isOneToOne: false
      referencedRelation: "player_games"
      referencedColumns: ["season_id"]
    },{
      foreignKeyName: "challenges_season_id_fkey"
      columns: ["season_id"]
isOneToOne: false
      referencedRelation: "season_days"
      referencedColumns: ["season_id"]
    },{
      foreignKeyName: "challenges_season_id_fkey"
      columns: ["season_id"]
isOneToOne: false
      referencedRelation: "seasons"
      referencedColumns: ["id"]
    }
                  ]
                },"comments": {
                  Row: {
                    "body": string,"created_at": string,"game_id": string,"id": string,"kind": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"created_at"?: string,"game_id": string,"id"?: string,"kind": string,"user_id": string
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"game_id"?: string,"id"?: string,"kind"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "comments_game_id_fkey"
      columns: ["game_id"]
isOneToOne: false
      referencedRelation: "games"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "comments_game_id_fkey"
      columns: ["game_id"]
isOneToOne: false
      referencedRelation: "player_games"
      referencedColumns: ["game_id"]
    },{
      foreignKeyName: "comments_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"crew_games": {
                  Row: {
                    "beaten": number,"beaten_by": number,"date": string,"result": string,"score": number,"season_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "beaten": number,"beaten_by": number,"date": string,"result": string,"score": number,"season_id": string,"user_id": string
                  }
                  Update: {
                    "beaten"?: number,"beaten_by"?: number,"date"?: string,"result"?: string,"score"?: number,"season_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "crew_games_season_id_fkey"
      columns: ["season_id"]
isOneToOne: false
      referencedRelation: "player_games"
      referencedColumns: ["season_id"]
    },{
      foreignKeyName: "crew_games_season_id_fkey"
      columns: ["season_id"]
isOneToOne: false
      referencedRelation: "season_days"
      referencedColumns: ["season_id"]
    },{
      foreignKeyName: "crew_games_season_id_fkey"
      columns: ["season_id"]
isOneToOne: false
      referencedRelation: "seasons"
      referencedColumns: ["id"]
    }
                  ]
                },"crew_members": {
                  Row: {
                    "color": number,"crew_id": string,"joined_at": string,"role": string,"status": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "color"?: number,"crew_id": string,"joined_at"?: string,"role"?: string,"status"?: string,"user_id": string
                  }
                  Update: {
                    "color"?: number,"crew_id"?: string,"joined_at"?: string,"role"?: string,"status"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "crew_members_crew_id_fkey"
      columns: ["crew_id"]
isOneToOne: false
      referencedRelation: "crews"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "crew_members_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"crews": {
                  Row: {
                    "commissioner_id": string,"crew_tz": string,"id": string,"invite_code": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "commissioner_id": string,"crew_tz"?: string,"id"?: string,"invite_code": string,"name": string
                  }
                  Update: {
                    "commissioner_id"?: string,"crew_tz"?: string,"id"?: string,"invite_code"?: string,"name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "crews_commissioner_id_fkey"
      columns: ["commissioner_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"daily_stats": {
                  Row: {
                    "distance_m": number,"flag_checked": boolean,"flags": (string)[],"flights": number,"home_tz": string,"id": string,"local_date": string,"locked_at": string | null,"note": string | null,"sources": (string)[],"status": Database["public"]['Enums']["daily_status"],"steps": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "distance_m"?: number,"flag_checked"?: boolean,"flags"?: (string)[],"flights"?: number,"home_tz": string,"id"?: string,"local_date": string,"locked_at"?: string | null,"note"?: string | null,"sources"?: (string)[],"status"?: Database["public"]['Enums']["daily_status"],"steps"?: number,"user_id": string
                  }
                  Update: {
                    "distance_m"?: number,"flag_checked"?: boolean,"flags"?: (string)[],"flights"?: number,"home_tz"?: string,"id"?: string,"local_date"?: string,"locked_at"?: string | null,"note"?: string | null,"sources"?: (string)[],"status"?: Database["public"]['Enums']["daily_status"],"steps"?: number,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "daily_stats_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"day_flags": {
                  Row: {
                    "closes_at": string,"date": string,"id": string,"note": string | null,"opened_at": string,"outcome": string | null,"reasons": (string)[],"season_id": string,"steps": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "closes_at": string,"date": string,"id"?: string,"note"?: string | null,"opened_at"?: string,"outcome"?: string | null,"reasons": (string)[],"season_id": string,"steps": number,"user_id": string
                  }
                  Update: {
                    "closes_at"?: string,"date"?: string,"id"?: string,"note"?: string | null,"opened_at"?: string,"outcome"?: string | null,"reasons"?: (string)[],"season_id"?: string,"steps"?: number,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "day_flags_season_id_fkey"
      columns: ["season_id"]
isOneToOne: false
      referencedRelation: "player_games"
      referencedColumns: ["season_id"]
    },{
      foreignKeyName: "day_flags_season_id_fkey"
      columns: ["season_id"]
isOneToOne: false
      referencedRelation: "season_days"
      referencedColumns: ["season_id"]
    },{
      foreignKeyName: "day_flags_season_id_fkey"
      columns: ["season_id"]
isOneToOne: false
      referencedRelation: "seasons"
      referencedColumns: ["id"]
    }
                  ]
                },"game_leads": {
                  Row: {
                    "game_id": string,"leader": string
                  }
                  ComputedFields: never
                  Insert: {
                    "game_id": string,"leader": string
                  }
                  Update: {
                    "game_id"?: string,"leader"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "game_leads_game_id_fkey"
      columns: ["game_id"]
isOneToOne: true
      referencedRelation: "games"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "game_leads_game_id_fkey"
      columns: ["game_id"]
isOneToOne: true
      referencedRelation: "player_games"
      referencedColumns: ["game_id"]
    }
                  ]
                },"games": {
                  Row: {
                    "date": string,"id": string,"is_forfeit": boolean,"phase": string,"player_a": string,"player_b": string,"score_a": number | null,"score_b": number | null,"season_id": string,"series_id": string | null,"status": Database["public"]['Enums']["game_status"],"winner": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "date": string,"id"?: string,"is_forfeit"?: boolean,"phase"?: string,"player_a": string,"player_b": string,"score_a"?: number | null,"score_b"?: number | null,"season_id": string,"series_id"?: string | null,"status"?: Database["public"]['Enums']["game_status"],"winner"?: string | null
                  }
                  Update: {
                    "date"?: string,"id"?: string,"is_forfeit"?: boolean,"phase"?: string,"player_a"?: string,"player_b"?: string,"score_a"?: number | null,"score_b"?: number | null,"season_id"?: string,"series_id"?: string | null,"status"?: Database["public"]['Enums']["game_status"],"winner"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "games_season_id_fkey"
      columns: ["season_id"]
isOneToOne: false
      referencedRelation: "player_games"
      referencedColumns: ["season_id"]
    },{
      foreignKeyName: "games_season_id_fkey"
      columns: ["season_id"]
isOneToOne: false
      referencedRelation: "season_days"
      referencedColumns: ["season_id"]
    },{
      foreignKeyName: "games_season_id_fkey"
      columns: ["season_id"]
isOneToOne: false
      referencedRelation: "seasons"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "games_series_id_fkey"
      columns: ["series_id"]
isOneToOne: false
      referencedRelation: "playoff_series"
      referencedColumns: ["id"]
    }
                  ]
                },"hours": {
                  Row: {
                    "distance_m": number,"flights": number,"hour_start_utc": string,"steps": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "distance_m"?: number,"flights"?: number,"hour_start_utc": string,"steps"?: number,"user_id": string
                  }
                  Update: {
                    "distance_m"?: number,"flights"?: number,"hour_start_utc"?: string,"steps"?: number,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "hours_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"invariant_runs": {
                  Row: {
                    "ok": boolean,"problems": NonNullable<Json>,"ran_at": string,"run_date": string,"seasons_checked": number
                  }
                  ComputedFields: never
                  Insert: {
                    "ok": boolean,"problems"?: NonNullable<Json>,"ran_at": string,"run_date": string,"seasons_checked": number
                  }
                  Update: {
                    "ok"?: boolean,"problems"?: NonNullable<Json>,"ran_at"?: string,"run_date"?: string,"seasons_checked"?: number
                  }
                  Relationships: [
                    
                  ]
                },"invite_misses": {
                  Row: {
                    "at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "at"?: string,"user_id": string
                  }
                  Update: {
                    "at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"journey_days": {
                  Row: {
                    "date": string,"distance_m": number,"journey_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "date": string,"distance_m": number,"journey_id": string,"user_id": string
                  }
                  Update: {
                    "date"?: string,"distance_m"?: number,"journey_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "journey_days_journey_id_fkey"
      columns: ["journey_id"]
isOneToOne: false
      referencedRelation: "journeys"
      referencedColumns: ["id"]
    }
                  ]
                },"journey_milestones": {
                  Row: {
                    "city": string,"journey_id": string,"mile": number,"passed_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "city": string,"journey_id": string,"mile": number,"passed_at"?: string
                  }
                  Update: {
                    "city"?: string,"journey_id"?: string,"mile"?: number,"passed_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "journey_milestones_journey_id_fkey"
      columns: ["journey_id"]
isOneToOne: false
      referencedRelation: "journeys"
      referencedColumns: ["id"]
    }
                  ]
                },"journeys": {
                  Row: {
                    "completed_on": string | null,"created_at": string,"crew_id": string,"id": string,"route_id": string,"started_on": string
                  }
                  ComputedFields: never
                  Insert: {
                    "completed_on"?: string | null,"created_at"?: string,"crew_id": string,"id"?: string,"route_id": string,"started_on": string
                  }
                  Update: {
                    "completed_on"?: string | null,"created_at"?: string,"crew_id"?: string,"id"?: string,"route_id"?: string,"started_on"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "journeys_crew_id_fkey"
      columns: ["crew_id"]
isOneToOne: false
      referencedRelation: "crews"
      referencedColumns: ["id"]
    }
                  ]
                },"modifiers": {
                  Row: {
                    "date": string,"season_id": string,"type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "date": string,"season_id": string,"type": string
                  }
                  Update: {
                    "date"?: string,"season_id"?: string,"type"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "modifiers_season_id_fkey"
      columns: ["season_id"]
isOneToOne: false
      referencedRelation: "player_games"
      referencedColumns: ["season_id"]
    },{
      foreignKeyName: "modifiers_season_id_fkey"
      columns: ["season_id"]
isOneToOne: false
      referencedRelation: "season_days"
      referencedColumns: ["season_id"]
    },{
      foreignKeyName: "modifiers_season_id_fkey"
      columns: ["season_id"]
isOneToOne: false
      referencedRelation: "seasons"
      referencedColumns: ["id"]
    }
                  ]
                },"notification_queue": {
                  Row: {
                    "body": string,"created_at": string,"dedupe_key": string,"due_at_utc": string,"id": number,"sent_at": string | null,"title": string,"type": string,"url": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"created_at"?: string,"dedupe_key": string,"due_at_utc": string,"id"?: never,"sent_at"?: string | null,"title": string,"type": string,"url": string,"user_id": string
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"dedupe_key"?: string,"due_at_utc"?: string,"id"?: never,"sent_at"?: string | null,"title"?: string,"type"?: string,"url"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notification_queue_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"nudges": {
                  Row: {
                    "day": string,"from_id": string,"to_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "day": string,"from_id": string,"to_id": string
                  }
                  Update: {
                    "day"?: string,"from_id"?: string,"to_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "nudges_from_id_fkey"
      columns: ["from_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "nudges_to_id_fkey"
      columns: ["to_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"phase0_checks": {
                  Row: {
                    "entered_at": string,"health_steps": number,"local_date": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "entered_at"?: string,"health_steps": number,"local_date": string,"user_id"?: string
                  }
                  Update: {
                    "entered_at"?: string,"health_steps"?: number,"local_date"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "phase0_checks_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"playoff_series": {
                  Row: {
                    "id": string,"player_a": string,"player_b": string,"round": number,"season_id": string,"seed_a": number,"seed_b": number,"winner": string | null,"wins_a": number,"wins_b": number
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"player_a": string,"player_b": string,"round": number,"season_id": string,"seed_a": number,"seed_b": number,"winner"?: string | null,"wins_a"?: number,"wins_b"?: number
                  }
                  Update: {
                    "id"?: string,"player_a"?: string,"player_b"?: string,"round"?: number,"season_id"?: string,"seed_a"?: number,"seed_b"?: number,"winner"?: string | null,"wins_a"?: number,"wins_b"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "playoff_series_season_id_fkey"
      columns: ["season_id"]
isOneToOne: false
      referencedRelation: "player_games"
      referencedColumns: ["season_id"]
    },{
      foreignKeyName: "playoff_series_season_id_fkey"
      columns: ["season_id"]
isOneToOne: false
      referencedRelation: "season_days"
      referencedColumns: ["season_id"]
    },{
      foreignKeyName: "playoff_series_season_id_fkey"
      columns: ["season_id"]
isOneToOne: false
      referencedRelation: "seasons"
      referencedColumns: ["id"]
    }
                  ]
                },"push_subscriptions": {
                  Row: {
                    "created_at": string,"endpoint": string,"keys": NonNullable<Json>,"prefs": NonNullable<Json>,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"endpoint": string,"keys": NonNullable<Json>,"prefs"?: NonNullable<Json>,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"endpoint"?: string,"keys"?: NonNullable<Json>,"prefs"?: NonNullable<Json>,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "push_subscriptions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"review_votes": {
                  Row: {
                    "flag_id": string,"vote": string,"voter_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "flag_id": string,"vote": string,"voter_id": string
                  }
                  Update: {
                    "flag_id"?: string,"vote"?: string,"voter_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "review_votes_flag_id_fkey"
      columns: ["flag_id"]
isOneToOne: false
      referencedRelation: "day_flags"
      referencedColumns: ["id"]
    }
                  ]
                },"season_players": {
                  Row: {
                    "crew_l": number,"crew_t": number,"crew_w": number,"h2h_l": number,"h2h_t": number,"h2h_w": number,"home_tz": string,"inactive_from": string | null,"points_against": number,"points_for": number,"rank": number | null,"season_id": string,"seed": number | null,"status": string,"steps": number,"streak_length": number,"streak_result": string | null,"user_id": string,"win_pct_thousandths": number
                  }
                  ComputedFields: never
                  Insert: {
                    "crew_l"?: number,"crew_t"?: number,"crew_w"?: number,"h2h_l"?: number,"h2h_t"?: number,"h2h_w"?: number,"home_tz": string,"inactive_from"?: string | null,"points_against"?: number,"points_for"?: number,"rank"?: number | null,"season_id": string,"seed"?: number | null,"status"?: string,"steps"?: number,"streak_length"?: number,"streak_result"?: string | null,"user_id": string,"win_pct_thousandths"?: number
                  }
                  Update: {
                    "crew_l"?: number,"crew_t"?: number,"crew_w"?: number,"h2h_l"?: number,"h2h_t"?: number,"h2h_w"?: number,"home_tz"?: string,"inactive_from"?: string | null,"points_against"?: number,"points_for"?: number,"rank"?: number | null,"season_id"?: string,"seed"?: number | null,"status"?: string,"steps"?: number,"streak_length"?: number,"streak_result"?: string | null,"user_id"?: string,"win_pct_thousandths"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "season_players_season_id_fkey"
      columns: ["season_id"]
isOneToOne: false
      referencedRelation: "player_games"
      referencedColumns: ["season_id"]
    },{
      foreignKeyName: "season_players_season_id_fkey"
      columns: ["season_id"]
isOneToOne: false
      referencedRelation: "season_days"
      referencedColumns: ["season_id"]
    },{
      foreignKeyName: "season_players_season_id_fkey"
      columns: ["season_id"]
isOneToOne: false
      referencedRelation: "seasons"
      referencedColumns: ["id"]
    }
                  ]
                },"seasons": {
                  Row: {
                    "bracket_size": number | null,"champion_id": string | null,"crew_game_on": boolean,"crew_id": string,"draw_seed": string | null,"id": string,"modifier_config": NonNullable<Json>,"month": string,"rosters_locked_at": string | null,"scoring_config": NonNullable<Json>,"start_date": string,"status": Database["public"]['Enums']["season_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "bracket_size"?: number | null,"champion_id"?: string | null,"crew_game_on"?: boolean,"crew_id": string,"draw_seed"?: string | null,"id"?: string,"modifier_config"?: NonNullable<Json>,"month": string,"rosters_locked_at"?: string | null,"scoring_config"?: NonNullable<Json>,"start_date": string,"status"?: Database["public"]['Enums']["season_status"]
                  }
                  Update: {
                    "bracket_size"?: number | null,"champion_id"?: string | null,"crew_game_on"?: boolean,"crew_id"?: string,"draw_seed"?: string | null,"id"?: string,"modifier_config"?: NonNullable<Json>,"month"?: string,"rosters_locked_at"?: string | null,"scoring_config"?: NonNullable<Json>,"start_date"?: string,"status"?: Database["public"]['Enums']["season_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "seasons_crew_id_fkey"
      columns: ["crew_id"]
isOneToOne: false
      referencedRelation: "crews"
      referencedColumns: ["id"]
    }
                  ]
                },"source_hours": {
                  Row: {
                    "distance_m": number,"flights": number,"hour_start_utc": string,"source_name": string,"steps": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "distance_m"?: number,"flights"?: number,"hour_start_utc": string,"source_name": string,"steps"?: number,"user_id": string
                  }
                  Update: {
                    "distance_m"?: number,"flights"?: number,"hour_start_utc"?: string,"source_name"?: string,"steps"?: number,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "source_hours_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"sync_keys": {
                  Row: {
                    "created_at": string,"key_hash": string,"last_used_at": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"key_hash": string,"last_used_at"?: string | null,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"key_hash"?: string,"last_used_at"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sync_keys_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"sync_log": {
                  Row: {
                    "dates": (string)[],"id": number,"synced_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "dates"?: (string)[],"id"?: never,"synced_at"?: string,"user_id": string
                  }
                  Update: {
                    "dates"?: (string)[],"id"?: never,"synced_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sync_log_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"users": {
                  Row: {
                    "avatar_url": string | null,"created_at": string,"default_tz": string,"dev_note": string | null,"display_name": string,"email": string,"id": string,"onboarding_step": string,"username": string
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_url"?: string | null,"created_at"?: string,"default_tz": string,"dev_note"?: string | null,"display_name": string,"email": string,"id": string,"onboarding_step"?: string,"username": string
                  }
                  Update: {
                    "avatar_url"?: string | null,"created_at"?: string,"default_tz"?: string,"dev_note"?: string | null,"display_name"?: string,"email"?: string,"id"?: string,"onboarding_step"?: string,"username"?: string
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            "career_stats": {
                  Row: {
                    "average_score": number | null,"championships": number | null,"crew_id": string,"high_score": number | null,"longest_win_streak": number | null,"losses": number | null,"low_score": number | null,"playoff_losses": number | null,"playoff_wins": number | null,"points_for": number | null,"seasons": number | null,"ten_k_days": number | null,"ties": number | null,"user_id": string,"wins": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "seasons_crew_id_fkey"
      columns: ["crew_id"]
isOneToOne: false
      referencedRelation: "crews"
      referencedColumns: ["id"]
    }
                  ]
                },"head_to_head": {
                  Row: {
                    "crew_id": string,"losses": number | null,"opponent_id": string | null,"points_against": number | null,"points_for": number | null,"ties": number | null,"user_id": string | null,"wins": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "seasons_crew_id_fkey"
      columns: ["crew_id"]
isOneToOne: false
      referencedRelation: "crews"
      referencedColumns: ["id"]
    }
                  ]
                },"player_games": {
                  Row: {
                    "crew_id": string,"date": string,"game_id": string,"is_forfeit": boolean,"month": string,"opp_score": number | null,"opponent_id": string | null,"phase": string,"result": string | null,"score": number | null,"season_id": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "seasons_crew_id_fkey"
      columns: ["crew_id"]
isOneToOne: false
      referencedRelation: "crews"
      referencedColumns: ["id"]
    }
                  ]
                },"record_book": {
                  Row: {
                    "crew_id": string | null,"date": string | null,"opponent_id": string | null,"record": string | null,"user_id": string | null,"value": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"revealed_modifiers": {
                  Row: {
                    "date": string,"season_id": string,"type": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "modifiers_season_id_fkey"
      columns: ["season_id"]
isOneToOne: false
      referencedRelation: "player_games"
      referencedColumns: ["season_id"]
    },{
      foreignKeyName: "modifiers_season_id_fkey"
      columns: ["season_id"]
isOneToOne: false
      referencedRelation: "season_days"
      referencedColumns: ["season_id"]
    },{
      foreignKeyName: "modifiers_season_id_fkey"
      columns: ["season_id"]
isOneToOne: false
      referencedRelation: "seasons"
      referencedColumns: ["id"]
    }
                  ]
                },"season_audit_log": {
                  Row: {
                    "action": string,"actor": string | null,"after": Json | null,"at": string,"before": Json | null,"id": number,"season_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                           "action"?: string | null,"actor"?: string | null,"after"?: Json | null,"at"?: string | null,"before"?: Json | null,"id"?: number | null,"season_id"?: string | null
                         }
                        Update: {
                           "action"?: string | null,"actor"?: string | null,"after"?: Json | null,"at"?: string | null,"before"?: Json | null,"id"?: number | null,"season_id"?: string | null
                         }
                        Relationships: [
                    {
      foreignKeyName: "audit_log_actor_fkey"
      columns: ["actor"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "audit_log_season_id_fkey"
      columns: ["season_id"]
isOneToOne: false
      referencedRelation: "player_games"
      referencedColumns: ["season_id"]
    },{
      foreignKeyName: "audit_log_season_id_fkey"
      columns: ["season_id"]
isOneToOne: false
      referencedRelation: "season_days"
      referencedColumns: ["season_id"]
    },{
      foreignKeyName: "audit_log_season_id_fkey"
      columns: ["season_id"]
isOneToOne: false
      referencedRelation: "seasons"
      referencedColumns: ["id"]
    }
                  ]
                },"season_days": {
                  Row: {
                    "crew_id": string,"date": string,"season_id": string,"steps": number,"user_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "seasons_crew_id_fkey"
      columns: ["crew_id"]
isOneToOne: false
      referencedRelation: "crews"
      referencedColumns: ["id"]
    }
                  ]
                },"trophies": {
                  Row: {
                    "badge": string | null,"crew_id": string | null,"date": string | null,"season_id": string | null,"user_id": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"win_streaks": {
                  Row: {
                    "crew_id": string,"ended": string | null,"length": number | null,"started": string | null,"user_id": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "seasons_crew_id_fkey"
      columns: ["crew_id"]
isOneToOne: false
      referencedRelation: "crews"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Functions: {
            "account_prepare_delete":
{ Args: { "p_user_id": string }; Returns: undefined
                           },
"admin_overview":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"app_now":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"challenge_apply":
{ Args: { "p_challenge_id": string,"p_days": Json,"p_entries": Json,"p_status": string,"p_winners": (string)[] }; Returns: undefined
                           },
"challenge_create":
{ Args: { "p_config": Json,"p_crew_id": string,"p_days": number,"p_invitees": (string)[],"p_rules"?: Json,"p_start": string,"p_team_two"?: (string)[],"p_type": string,"p_user_id": string }; Returns: {
              "challenge_id": string,"result": string
            }[]
                           },
"challenge_mark_left":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"challenge_respond":
{ Args: { "p_accept": boolean,"p_challenge_id": string,"p_user_id": string }; Returns: string
                           },
"comment_add":
{ Args: { "p_body": string,"p_game_id": string,"p_kind": string,"p_user_id": string }; Returns: string
                           },
"crew_create":
{ Args: { "p_invite_code": string,"p_name": string,"p_user_id": string }; Returns: string
                           },
"crew_join":
{ Args: { "p_invite_code": string,"p_user_id": string }; Returns: {
              "crew_id": string,"result": string
            }[]
                           },
"crew_last_synced":
{ Args: { "p_crew_id": string }; Returns: {
              "last_sync_at": string,"user_id": string
            }[]
                           },
"crew_leave":
{ Args: { "p_crew_id": string,"p_user_id": string }; Returns: string
                           },
"day_flag_apply":
{ Args: { "p_date": string,"p_reasons": (string)[],"p_user_id": string }; Returns: undefined
                           },
"day_note":
{ Args: { "p_flag_id": string,"p_text": string,"p_user_id": string }; Returns: string
                           },
"flag_candidates":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"invite_blocked":
{ Args: { "p_user_id": string }; Returns: boolean
                           },
"invite_miss":
{ Args: { "p_user_id": string }; Returns: undefined
                           },
"journey_apply":
{ Args: { "p_completed": boolean,"p_journey_id": string,"p_milestones": Json }; Returns: undefined
                           },
"journey_meters":
{ Args: { "p_journey_id": string }; Returns: number
                           },
"journey_start":
{ Args: { "p_crew_id": string,"p_route_id": string,"p_user_id": string }; Returns: string
                           },
"journey_sync":
{ Args: Record<PropertyKey, never>; Returns: {
              "journey_id": string,"meters": number,"route_id": string
            }[]
                           },
"journey_totals":
{ Args: { "p_crew_id": string,"p_from": string,"p_to": string }; Returns: {
              "distance_m": number,"user_id": string
            }[]
                           },
"my_sync_status":
{ Args: Record<PropertyKey, never>; Returns: {
              "home_tz": string,"last_sync_at": string,"today": string,"yesterday": string
            }[]
                           },
"notification_claim_due":
{ Args: Record<PropertyKey, never>; Returns: {
              "body": string,
"created_at": string,
"dedupe_key": string,
"due_at_utc": string,
"id": number,
"sent_at": string | null,
"title": string,
"type": string,
"url": string,
"user_id": string
            }[]
                          SetofOptions: {
        from: "*"
        to: "notification_queue"
        isOneToOne: false
        isSetofReturn: true
      } },
"notify_data":
{ Args: { "p_season_id": string }; Returns: Json
                           },
"notify_season_ids":
{ Args: { "p_user_id"?: string }; Returns: string[]
                           },
"nudge_send":
{ Args: { "p_from": string,"p_to": string }; Returns: string
                           },
"record_invariant_run":
{ Args: { "p_problems": Json,"p_seasons": number }; Returns: undefined
                           },
"review_close":
{ Args: { "p_flag_id": string,"p_voided": boolean }; Returns: undefined
                           },
"review_vote":
{ Args: { "p_flag_id": string,"p_user_id": string,"p_vote": string }; Returns: string
                           },
"reviews_due":
{ Args: Record<PropertyKey, never>; Returns: {
              "flag_id": string,"other_players": number,"void_votes": number
            }[]
                           },
"season_apply_playoffs":
{ Args: { "p_playoffs": Json,"p_season_id": string }; Returns: undefined
                           },
"season_apply_results":
{ Args: { "p_crew": Json,"p_draws": Json,"p_games": Json,"p_players": Json,"p_season_id": string }; Returns: undefined
                           },
"season_cancel":
{ Args: { "p_actor": string,"p_season_id": string }; Returns: string
                           },
"season_leave":
{ Args: { "p_season_id": string,"p_user_id": string }; Returns: string
                           },
"season_lock":
{ Args: { "p_draw_seed": string,"p_modifiers": Json,"p_scoring": Json,"p_season_id": string }; Returns: string
                           },
"season_publish":
{ Args: { "p_days": Json,"p_modifiers": Json,"p_season_id": string }; Returns: string
                           },
"season_remove_player":
{ Args: { "p_actor": string,"p_season_id": string,"p_user_id": string }; Returns: string
                           },
"season_settings":
{ Args: { "p_crew_game": boolean,"p_modifiers": Json,"p_scoring": Json,"p_season_id": string,"p_user_id": string }; Returns: string
                           },
"season_signup":
{ Args: { "p_home_tz": string,"p_season_id": string,"p_user_id": string }; Returns: string
                           },
"season_start_short":
{ Args: { "p_crew_id": string,"p_start": string,"p_user_id": string }; Returns: string
                           },
"season_tick_data":
{ Args: { "p_season_id": string }; Returns: Json
                           },
"seasons_open_due":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"seasons_start_due":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"sync_apply":
{ Args: { "p_days": Json,"p_home_tz": string,"p_hours": Json,"p_source_hours": Json,"p_user_id": string }; Returns: Json
                           },
"sync_auth":
{ Args: { "p_key_hash": string }; Returns: {
              "home_tz": string,"rate_limited": boolean,"server_now": string,"user_id": string
            }[]
                           },
"sync_key_rotate":
{ Args: { "p_key_hash": string,"p_user_id": string }; Returns: undefined
                           },
"tick_days":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           }
          }
          Enums: {
            "daily_status": "live"|"finalizing"|"locked"|"review"|"voided","game_status": "scheduled"|"live"|"finalizing"|"review"|"final","season_status": "draft"|"signup"|"scheduled"|"live"|"rest"|"playoffs"|"final"|"cancelled"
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
            "daily_status": ["live", "finalizing", "locked", "review", "voided"],"game_status": ["scheduled", "live", "finalizing", "review", "final"],"season_status": ["draft", "signup", "scheduled", "live", "rest", "playoffs", "final", "cancelled"]
          }
        }
} as const
