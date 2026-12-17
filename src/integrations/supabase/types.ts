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
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      access_logs: {
        Row: {
          created_at: string
          details: string | null
          event_type: string
          id: string
          ip_address: string | null
          status: string
          user_agent: string | null
          user_email: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          details?: string | null
          event_type?: string
          id?: string
          ip_address?: string | null
          status?: string
          user_agent?: string | null
          user_email?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          details?: string | null
          event_type?: string
          id?: string
          ip_address?: string | null
          status?: string
          user_agent?: string | null
          user_email?: string | null
          user_id?: string
        }
        Relationships: []
      }
      activity_logs: {
        Row: {
          action: string
          admin_user_id: string
          created_at: string
          details: string | null
          id: string
          target_user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          admin_user_id: string
          created_at?: string
          details?: string | null
          id?: string
          target_user_id: string
        }
        Update: {
          action?: string
          admin_user_id?: string
          created_at?: string
          details?: string | null
          id?: string
          target_user_id?: string
        }
        Relationships: []
      }
      advbox_accounts_cache: {
        Row: {
          advbox_id: string
          created_at: string
          dados_json: Json | null
          id: string
          is_asaas: boolean
          last_sync_at: string
          nome: string
          tipo: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          advbox_id: string
          created_at?: string
          dados_json?: Json | null
          id?: string
          is_asaas?: boolean
          last_sync_at?: string
          nome: string
          tipo?: string | null
          updated_at?: string
        }
        Update: {
          advbox_id?: string
          created_at?: string
          dados_json?: Json | null
          id?: string
          is_asaas?: boolean
          last_sync_at?: string
          nome?: string
          tipo?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      advbox_bank_accounts_map: {
        Row: {
          advbox_id: number | null
          created_at: string
          fin_conta_id: string | null
          id: string
          nome: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          advbox_id?: number | null
          created_at?: string
          fin_conta_id?: string | null
          id?: string
          nome: string
          updated_at?: string
        }
        Update: {
          advbox_id?: number | null
          created_at?: string
          fin_conta_id?: string | null
          id?: string
          nome?: string
          updated_at?: string
        }
        Relationships: []
      }
      advbox_birthdays: {
        Row: {
          advbox_id: number
          birth_date: string | null
          birth_date_raw: string | null
          created_at: string
          created_at_advbox: string | null
          customer_name: string
          email: string | null
          id: string
          phone: string | null
          status: string | null
          synced_at: string
          updated_at: string
          updated_at_advbox: string | null
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          advbox_id: number
          birth_date?: string | null
          birth_date_raw?: string | null
          created_at?: string
          created_at_advbox?: string | null
          customer_name: string
          email?: string | null
          id?: string
          phone?: string | null
          status?: string | null
          synced_at?: string
          updated_at?: string
          updated_at_advbox?: string | null
          whatsapp?: string | null
        }
        Update: {
          advbox_id?: number
          birth_date?: string | null
          birth_date_raw?: string | null
          created_at?: string
          created_at_advbox?: string | null
          customer_name?: string
          email?: string | null
          id?: string
          phone?: string | null
          status?: string | null
          synced_at?: string
          updated_at?: string
          updated_at_advbox?: string | null
          whatsapp?: string | null
        }
        Relationships: []
      }
      advbox_categories_cache: {
        Row: {
          advbox_id: string
          created_at: string
          dados_json: Json | null
          id: string
          last_sync_at: string
          nome: string
          tipo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          advbox_id: string
          created_at?: string
          dados_json?: Json | null
          id?: string
          last_sync_at?: string
          nome: string
          tipo?: string
          updated_at?: string
        }
        Update: {
          advbox_id?: string
          created_at?: string
          dados_json?: Json | null
          id?: string
          last_sync_at?: string
          nome?: string
          tipo?: string
          updated_at?: string
        }
        Relationships: []
      }
      advbox_categories_map: {
        Row: {
          advbox_id: number | null
          advbox_type: string | null
          created_at: string
          id: string
          nome: string
          tipo: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          advbox_id?: number | null
          advbox_type?: string | null
          created_at?: string
          id?: string
          nome: string
          tipo?: string | null
          updated_at?: string
        }
        Update: {
          advbox_id?: number | null
          advbox_type?: string | null
          created_at?: string
          id?: string
          nome?: string
          tipo?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      advbox_clients: {
        Row: {
          advbox_id: number
          cnpj: string | null
          cpf: string | null
          cpf_digits: string | null
          created_at: string
          document: string | null
          email: string | null
          name: string | null
          person_type: string | null
          phone: string | null
          raw: Json | null
          type: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          advbox_id: number
          cnpj?: string | null
          cpf?: string | null
          cpf_digits?: never
          created_at?: string
          document?: string | null
          email?: string | null
          name?: string | null
          person_type?: string | null
          phone?: string | null
          raw?: Json | null
          type?: string | null
          updated_at?: string
        }
        Update: {
          advbox_id?: number
          cnpj?: string | null
          cpf?: string | null
          cpf_digits?: never
          created_at?: string
          document?: string | null
          email?: string | null
          name?: string | null
          person_type?: string | null
          phone?: string | null
          raw?: Json | null
          type?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      advbox_cost_centers_cache: {
        Row: {
          advbox_id: string
          created_at: string
          dados_json: Json | null
          id: string
          last_sync_at: string
          nome: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          advbox_id: string
          created_at?: string
          dados_json?: Json | null
          id?: string
          last_sync_at?: string
          nome: string
          updated_at?: string
        }
        Update: {
          advbox_id?: string
          created_at?: string
          dados_json?: Json | null
          id?: string
          last_sync_at?: string
          nome?: string
          updated_at?: string
        }
        Relationships: []
      }
      advbox_cost_centers_map: {
        Row: {
          advbox_id: number | null
          created_at: string
          id: string
          nome: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          advbox_id?: number | null
          created_at?: string
          id?: string
          nome: string
          updated_at?: string
        }
        Update: {
          advbox_id?: number | null
          created_at?: string
          id?: string
          nome?: string
          updated_at?: string
        }
        Relationships: []
      }
      advbox_dashboard_cache: {
        Row: {
          backfill_progress: Json | null
          clients_count: number | null
          id: string
          last_full_sync_at: string | null
          lawsuits_count: number | null
          movements_count: number | null
          next_movements_offset: number | null
          tasks_count: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          backfill_progress?: Json | null
          clients_count?: number | null
          id?: string
          last_full_sync_at?: string | null
          lawsuits_count?: number | null
          movements_count?: number | null
          next_movements_offset?: number | null
          tasks_count?: number | null
          updated_at?: string
        }
        Update: {
          backfill_progress?: Json | null
          clients_count?: number | null
          id?: string
          last_full_sync_at?: string | null
          lawsuits_count?: number | null
          movements_count?: number | null
          next_movements_offset?: number | null
          tasks_count?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      advbox_financial_sync: {
        Row: {
          advbox_data: NonNullable<Json>
          advbox_transaction_id: string
          id: string
          lancamento_id: string | null
          last_updated: string
        }
        ComputedFields: never
        Insert: {
          advbox_data: NonNullable<Json>
          advbox_transaction_id: string
          id?: string
          lancamento_id?: string | null
          last_updated?: string
        }
        Update: {
          advbox_data?: NonNullable<Json>
          advbox_transaction_id?: string
          id?: string
          lancamento_id?: string | null
          last_updated?: string
        }
        Relationships: [
          {
            foreignKeyName: "advbox_financial_sync_lancamento_id_fkey"
            columns: ["lancamento_id"]
            isOneToOne: false
            referencedRelation: "fin_lancamentos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "advbox_financial_sync_lancamento_id_fkey"
            columns: ["lancamento_id"]
            isOneToOne: false
            referencedRelation: "v_fin_cobrancas_problematicas"
            referencedColumns: ["lancamento_id"]
          },
        ]
      }
      advbox_lawsuits: {
        Row: {
          advbox_id: number
          area: string | null
          backfill_em: string | null
          backfill_tentativas: number
          court: string | null
          created_at: string
          customer_id: number | null
          customer_name: string | null
          distribuicao_at: string | null
          encerrado_at: string | null
          last_movement_at: string | null
          name: string | null
          number: string | null
          phase: string | null
          phase_id: number | null
          raw: Json | null
          responsible_id: number | null
          responsible_name: string | null
          status: string | null
          status_id: number | null
          updated_at: string
          value: number | null
        }
        ComputedFields: never
        Insert: {
          advbox_id: number
          area?: string | null
          backfill_em?: string | null
          backfill_tentativas?: number
          court?: string | null
          created_at?: string
          customer_id?: number | null
          customer_name?: string | null
          distribuicao_at?: string | null
          encerrado_at?: string | null
          last_movement_at?: string | null
          name?: string | null
          number?: string | null
          phase?: string | null
          phase_id?: number | null
          raw?: Json | null
          responsible_id?: number | null
          responsible_name?: string | null
          status?: string | null
          status_id?: number | null
          updated_at?: string
          value?: number | null
        }
        Update: {
          advbox_id?: number
          area?: string | null
          backfill_em?: string | null
          backfill_tentativas?: number
          court?: string | null
          created_at?: string
          customer_id?: number | null
          customer_name?: string | null
          distribuicao_at?: string | null
          encerrado_at?: string | null
          last_movement_at?: string | null
          name?: string | null
          number?: string | null
          phase?: string | null
          phase_id?: number | null
          raw?: Json | null
          responsible_id?: number | null
          responsible_name?: string | null
          status?: string | null
          status_id?: number | null
          updated_at?: string
          value?: number | null
        }
        Relationships: []
      }
      advbox_movements: {
        Row: {
          advbox_id: string
          created_at: string
          date: string | null
          description: string | null
          id: string
          lawsuit_id: number | null
          raw: Json | null
          source: string
          type: string | null
          user_id: number | null
          user_name: string | null
        }
        ComputedFields: never
        Insert: {
          advbox_id: string
          created_at?: string
          date?: string | null
          description?: string | null
          id?: string
          lawsuit_id?: number | null
          raw?: Json | null
          source?: string
          type?: string | null
          user_id?: number | null
          user_name?: string | null
        }
        Update: {
          advbox_id?: string
          created_at?: string
          date?: string | null
          description?: string | null
          id?: string
          lawsuit_id?: number | null
          raw?: Json | null
          source?: string
          type?: string | null
          user_id?: number | null
          user_name?: string | null
        }
        Relationships: []
      }
      advbox_people_cache: {
        Row: {
          advbox_id: string
          cpf_cnpj: string | null
          created_at: string
          dados_json: Json | null
          email: string | null
          id: string
          last_sync_at: string
          nome: string
          telefone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          advbox_id: string
          cpf_cnpj?: string | null
          created_at?: string
          dados_json?: Json | null
          email?: string | null
          id?: string
          last_sync_at?: string
          nome: string
          telefone?: string | null
          updated_at?: string
        }
        Update: {
          advbox_id?: string
          cpf_cnpj?: string | null
          created_at?: string
          dados_json?: Json | null
          email?: string | null
          id?: string
          last_sync_at?: string
          nome?: string
          telefone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      advbox_push_log: {
        Row: {
          action: string
          advbox_response: Json | null
          advbox_transaction_id: string | null
          created_at: string
          http_status: number | null
          id: string
          lancamento_id: string | null
          message: string | null
          request_payload: Json | null
        }
        ComputedFields: never
        Insert: {
          action: string
          advbox_response?: Json | null
          advbox_transaction_id?: string | null
          created_at?: string
          http_status?: number | null
          id?: string
          lancamento_id?: string | null
          message?: string | null
          request_payload?: Json | null
        }
        Update: {
          action?: string
          advbox_response?: Json | null
          advbox_transaction_id?: string | null
          created_at?: string
          http_status?: number | null
          id?: string
          lancamento_id?: string | null
          message?: string | null
          request_payload?: Json | null
        }
        Relationships: []
      }
      advbox_registration_report_config: {
        Row: {
          group_id: string | null
          group_name: string | null
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          group_id?: string | null
          group_name?: string | null
          id?: string
          updated_at?: string
        }
        Update: {
          group_id?: string | null
          group_name?: string | null
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      advbox_registration_report_logs: {
        Row: {
          clients_count: number
          created_at: string
          created_by: string
          error_message: string | null
          group_id: string
          group_name: string | null
          id: string
          message_id: string | null
          processes_count: number
          status: string
          tasks_count: number
          week_end: string
          week_start: string
        }
        ComputedFields: never
        Insert: {
          clients_count: number
          created_at?: string
          created_by?: string
          error_message?: string | null
          group_id: string
          group_name?: string | null
          id?: string
          message_id?: string | null
          processes_count: number
          status?: string
          tasks_count: number
          week_end: string
          week_start: string
        }
        Update: {
          clients_count?: number
          created_at?: string
          created_by?: string
          error_message?: string | null
          group_id?: string
          group_name?: string | null
          id?: string
          message_id?: string | null
          processes_count?: number
          status?: string
          tasks_count?: number
          week_end?: string
          week_start?: string
        }
        Relationships: []
      }
      advbox_settings_sync_log: {
        Row: {
          bank_accounts_count: number | null
          categories_count: number | null
          cost_centers_count: number | null
          details: Json | null
          error: string | null
          id: string
          ran_at: string
          success: boolean | null
          users_count: number | null
        }
        ComputedFields: never
        Insert: {
          bank_accounts_count?: number | null
          categories_count?: number | null
          cost_centers_count?: number | null
          details?: Json | null
          error?: string | null
          id?: string
          ran_at?: string
          success?: boolean | null
          users_count?: number | null
        }
        Update: {
          bank_accounts_count?: number | null
          categories_count?: number | null
          cost_centers_count?: number | null
          details?: Json | null
          error?: string | null
          id?: string
          ran_at?: string
          success?: boolean | null
          users_count?: number | null
        }
        Relationships: []
      }
      advbox_sync_runs: {
        Row: {
          error_message: string | null
          finished_at: string | null
          function_name: string
          id: string
          payload: Json | null
          records_synced: number | null
          started_at: string
          status: string
        }
        ComputedFields: never
        Insert: {
          error_message?: string | null
          finished_at?: string | null
          function_name: string
          id?: string
          payload?: Json | null
          records_synced?: number | null
          started_at?: string
          status?: string
        }
        Update: {
          error_message?: string | null
          finished_at?: string | null
          function_name?: string
          id?: string
          payload?: Json | null
          records_synced?: number | null
          started_at?: string
          status?: string
        }
        Relationships: []
      }
      advbox_sync_status: {
        Row: {
          completed_at: string | null
          created_at: string
          end_date: string | null
          error_message: string | null
          id: string
          last_offset: number
          last_run_at: string | null
          months: number
          start_date: string | null
          status: string
          total_created: number
          total_processed: number
          total_skipped: number
          total_updated: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          end_date?: string | null
          error_message?: string | null
          id?: string
          last_offset?: number
          last_run_at?: string | null
          months?: number
          start_date?: string | null
          status?: string
          total_created?: number
          total_processed?: number
          total_skipped?: number
          total_updated?: number
          updated_at?: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          end_date?: string | null
          error_message?: string | null
          id?: string
          last_offset?: number
          last_run_at?: string | null
          months?: number
          start_date?: string | null
          status?: string
          total_created?: number
          total_processed?: number
          total_skipped?: number
          total_updated?: number
          updated_at?: string
        }
        Relationships: []
      }
      advbox_tarefas_cache: {
        Row: {
          advbox_task_id: string | null
          alterado_em: string | null
          author: string | null
          autor_buscado_em: string | null
          categoria: string
          comments: string | null
          concluida_em: string | null
          conclusao_origem: string | null
          created_at: string
          created_at_advbox: string | null
          customers_display: string | null
          date_deadline: string | null
          id: string
          lawsuit_id: number
          local: string | null
          primeira_vez_vista_em: string | null
          process_number: string | null
          responsaveis: NonNullable<Json>
          responsible: string | null
          responsible_user_ids: number[]
          start: string | null
          status: string | null
          synced_at: string
          task: string | null
        }
        ComputedFields: never
        Insert: {
          advbox_task_id?: string | null
          alterado_em?: string | null
          author?: string | null
          autor_buscado_em?: string | null
          categoria?: string
          comments?: string | null
          concluida_em?: string | null
          conclusao_origem?: string | null
          created_at?: string
          created_at_advbox?: string | null
          customers_display?: string | null
          date_deadline?: string | null
          id?: string
          lawsuit_id: number
          local?: string | null
          primeira_vez_vista_em?: string | null
          process_number?: string | null
          responsaveis?: NonNullable<Json>
          responsible?: string | null
          responsible_user_ids?: number[]
          start?: string | null
          status?: string | null
          synced_at?: string
          task?: string | null
        }
        Update: {
          advbox_task_id?: string | null
          alterado_em?: string | null
          author?: string | null
          autor_buscado_em?: string | null
          categoria?: string
          comments?: string | null
          concluida_em?: string | null
          conclusao_origem?: string | null
          created_at?: string
          created_at_advbox?: string | null
          customers_display?: string | null
          date_deadline?: string | null
          id?: string
          lawsuit_id?: number
          local?: string | null
          primeira_vez_vista_em?: string | null
          process_number?: string | null
          responsaveis?: NonNullable<Json>
          responsible?: string | null
          responsible_user_ids?: number[]
          start?: string | null
          status?: string | null
          synced_at?: string
          task?: string | null
        }
        Relationships: []
      }
      advbox_tasks: {
        Row: {
          advbox_id: number
          created_at: string
          customer_id: number | null
          date_deadline: string | null
          done: boolean
          lawsuit_id: number | null
          priority: string | null
          raw: Json | null
          responsible_id: number | null
          responsible_name: string | null
          start_date: string | null
          status: string | null
          title: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          advbox_id: number
          created_at?: string
          customer_id?: number | null
          date_deadline?: string | null
          done?: boolean
          lawsuit_id?: number | null
          priority?: string | null
          raw?: Json | null
          responsible_id?: number | null
          responsible_name?: string | null
          start_date?: string | null
          status?: string | null
          title?: string | null
          updated_at?: string
        }
        Update: {
          advbox_id?: number
          created_at?: string
          customer_id?: number | null
          date_deadline?: string | null
          done?: boolean
          lawsuit_id?: number | null
          priority?: string | null
          raw?: Json | null
          responsible_id?: number | null
          responsible_name?: string | null
          start_date?: string | null
          status?: string | null
          title?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      advbox_users_map: {
        Row: {
          advbox_id: number | null
          created_at: string
          id: string
          nome: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          advbox_id?: number | null
          created_at?: string
          id?: string
          nome: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          advbox_id?: number | null
          created_at?: string
          id?: string
          nome?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      agenda_eventos: {
        Row: {
          cor: string | null
          created_at: string
          created_by: string
          data_fim: string | null
          data_inicio: string
          descricao: string | null
          id: string
          lembrete: string | null
          local: string | null
          participantes: string[] | null
          sentenca_id: string | null
          sentenca_recurso_id: string | null
          titulo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cor?: string | null
          created_at?: string
          created_by: string
          data_fim?: string | null
          data_inicio: string
          descricao?: string | null
          id?: string
          lembrete?: string | null
          local?: string | null
          participantes?: string[] | null
          sentenca_id?: string | null
          sentenca_recurso_id?: string | null
          titulo: string
          updated_at?: string
        }
        Update: {
          cor?: string | null
          created_at?: string
          created_by?: string
          data_fim?: string | null
          data_inicio?: string
          descricao?: string | null
          id?: string
          lembrete?: string | null
          local?: string | null
          participantes?: string[] | null
          sentenca_id?: string | null
          sentenca_recurso_id?: string | null
          titulo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "agenda_eventos_sentenca_id_fkey"
            columns: ["sentenca_id"]
            isOneToOne: false
            referencedRelation: "sentencas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agenda_eventos_sentenca_recurso_id_fkey"
            columns: ["sentenca_recurso_id"]
            isOneToOne: true
            referencedRelation: "sentencas_recursos"
            referencedColumns: ["id"]
          },
        ]
      }
      agendamentos: {
        Row: {
          cliente_nome: string
          cliente_telefone: string | null
          created_at: string | null
          data_hora: string
          data_hora_fim: string | null
          descricao: string | null
          gerar_meet: boolean
          google_calendar_id: string
          google_event_id: string | null
          google_html_link: string | null
          google_updated_at: string | null
          id: string
          lembretes_minutos: number[]
          local: string | null
          meet_link: string | null
          observacoes: string | null
          origem: string | null
          participantes: string[]
          status: string | null
          tipo_atendimento: string | null
          titulo: string | null
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cliente_nome: string
          cliente_telefone?: string | null
          created_at?: string | null
          data_hora: string
          data_hora_fim?: string | null
          descricao?: string | null
          gerar_meet?: boolean
          google_calendar_id?: string
          google_event_id?: string | null
          google_html_link?: string | null
          google_updated_at?: string | null
          id?: string
          lembretes_minutos?: number[]
          local?: string | null
          meet_link?: string | null
          observacoes?: string | null
          origem?: string | null
          participantes?: string[]
          status?: string | null
          tipo_atendimento?: string | null
          titulo?: string | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          cliente_nome?: string
          cliente_telefone?: string | null
          created_at?: string | null
          data_hora?: string
          data_hora_fim?: string | null
          descricao?: string | null
          gerar_meet?: boolean
          google_calendar_id?: string
          google_event_id?: string | null
          google_html_link?: string | null
          google_updated_at?: string | null
          id?: string
          lembretes_minutos?: number[]
          local?: string | null
          meet_link?: string | null
          observacoes?: string | null
          origem?: string | null
          participantes?: string[]
          status?: string | null
          tipo_atendimento?: string | null
          titulo?: string | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      agent_config: {
        Row: {
          agente_id: string
          created_at: string | null
          dias_atendimento: string[] | null
          duracao_consulta: number | null
          endereco_escritorio: string | null
          horario_fim: string | null
          horario_inicio: string | null
          id: string
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          agente_id: string
          created_at?: string | null
          dias_atendimento?: string[] | null
          duracao_consulta?: number | null
          endereco_escritorio?: string | null
          horario_fim?: string | null
          horario_inicio?: string | null
          id?: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          agente_id?: string
          created_at?: string | null
          dias_atendimento?: string[] | null
          duracao_consulta?: number | null
          endereco_escritorio?: string | null
          horario_fim?: string | null
          horario_inicio?: string | null
          id?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      agent_logs: {
        Row: {
          action: string
          agent_id: string | null
          api_name: string | null
          api_response: string | null
          api_status_code: number | null
          conversation_id: string | null
          created_at: string
          details: string | null
          id: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          agent_id?: string | null
          api_name?: string | null
          api_response?: string | null
          api_status_code?: number | null
          conversation_id?: string | null
          created_at?: string
          details?: string | null
          id?: string
          status?: string
          user_id: string
        }
        Update: {
          action?: string
          agent_id?: string | null
          api_name?: string | null
          api_response?: string | null
          api_status_code?: number | null
          conversation_id?: string | null
          created_at?: string
          details?: string | null
          id?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_logs_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_agents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_logs_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_agents_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_logs_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "commercial_wa_conversations"
            referencedColumns: ["lead_id"]
          },
          {
            foreignKeyName: "agent_logs_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "commercial_wa_messages"
            referencedColumns: ["lead_id"]
          },
          {
            foreignKeyName: "agent_logs_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_message_favorites: {
        Row: {
          agent_id: string
          created_at: string
          id: string
          message_content: string
          message_role: string
          metadata: Json | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          agent_id: string
          created_at?: string
          id?: string
          message_content: string
          message_role?: string
          metadata?: Json | null
          user_id: string
        }
        Update: {
          agent_id?: string
          created_at?: string
          id?: string
          message_content?: string
          message_role?: string
          metadata?: Json | null
          user_id?: string
        }
        Relationships: []
      }
      agent_usage_history: {
        Row: {
          agent_id: string | null
          conversation_id: string | null
          cost_brl: number
          cost_usd: number
          created_at: string
          id: string
          message_id: string | null
          model: string | null
          provider: string | null
          tokens_in: number
          tokens_out: number
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          agent_id?: string | null
          conversation_id?: string | null
          cost_brl?: number
          cost_usd?: number
          created_at?: string
          id?: string
          message_id?: string | null
          model?: string | null
          provider?: string | null
          tokens_in?: number
          tokens_out?: number
          user_id?: string | null
        }
        Update: {
          agent_id?: string | null
          conversation_id?: string | null
          cost_brl?: number
          cost_usd?: number
          created_at?: string
          id?: string
          message_id?: string | null
          model?: string | null
          provider?: string | null
          tokens_in?: number
          tokens_out?: number
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "agent_usage_history_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "intranet_agents"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_agent_file_cache: {
        Row: {
          byte_size: number | null
          content_text: string | null
          created_at: string
          created_by: string | null
          expires_at: string
          extractor: string | null
          file_name: string | null
          id: string
          md5: string
          mime_type: string | null
          pages: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          byte_size?: number | null
          content_text?: string | null
          created_at?: string
          created_by?: string | null
          expires_at?: string
          extractor?: string | null
          file_name?: string | null
          id?: string
          md5: string
          mime_type?: string | null
          pages?: number | null
          updated_at?: string
        }
        Update: {
          byte_size?: number | null
          content_text?: string | null
          created_at?: string
          created_by?: string | null
          expires_at?: string
          extractor?: string | null
          file_name?: string | null
          id?: string
          md5?: string
          mime_type?: string | null
          pages?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      ai_assistant_config: {
        Row: {
          agent_id: string | null
          agent_name: string
          ai_model: string | null
          allow_reminders: boolean
          behavior_prompt: string | null
          communication_style: string
          company_description: string | null
          company_name: string | null
          created_at: string
          elevenlabs_enabled: boolean
          elevenlabs_voice_id: string | null
          id: string
          inactivity_action: string | null
          inactivity_message: string | null
          inactivity_timeout_minutes: number | null
          initial_message: string | null
          is_active: boolean
          max_tokens: number | null
          mode: string | null
          out_of_hours_message: string | null
          purpose: string
          response_delay_seconds: number
          restrict_topics: boolean
          show_typing_indicator: boolean
          sign_agent_name: boolean
          smart_training_search: boolean
          split_long_messages: boolean
          temperature: number | null
          updated_at: string
          use_emojis: boolean
          user_id: string
          voice_response_enabled: boolean
          website_url: string | null
          working_days: string | null
          working_hours_enabled: boolean | null
          working_hours_end: string | null
          working_hours_start: string | null
        }
        ComputedFields: never
        Insert: {
          agent_id?: string | null
          agent_name?: string
          ai_model?: string | null
          allow_reminders?: boolean
          behavior_prompt?: string | null
          communication_style?: string
          company_description?: string | null
          company_name?: string | null
          created_at?: string
          elevenlabs_enabled?: boolean
          elevenlabs_voice_id?: string | null
          id?: string
          inactivity_action?: string | null
          inactivity_message?: string | null
          inactivity_timeout_minutes?: number | null
          initial_message?: string | null
          is_active?: boolean
          max_tokens?: number | null
          mode?: string | null
          out_of_hours_message?: string | null
          purpose?: string
          response_delay_seconds?: number
          restrict_topics?: boolean
          show_typing_indicator?: boolean
          sign_agent_name?: boolean
          smart_training_search?: boolean
          split_long_messages?: boolean
          temperature?: number | null
          updated_at?: string
          use_emojis?: boolean
          user_id: string
          voice_response_enabled?: boolean
          website_url?: string | null
          working_days?: string | null
          working_hours_enabled?: boolean | null
          working_hours_end?: string | null
          working_hours_start?: string | null
        }
        Update: {
          agent_id?: string | null
          agent_name?: string
          ai_model?: string | null
          allow_reminders?: boolean
          behavior_prompt?: string | null
          communication_style?: string
          company_description?: string | null
          company_name?: string | null
          created_at?: string
          elevenlabs_enabled?: boolean
          elevenlabs_voice_id?: string | null
          id?: string
          inactivity_action?: string | null
          inactivity_message?: string | null
          inactivity_timeout_minutes?: number | null
          initial_message?: string | null
          is_active?: boolean
          max_tokens?: number | null
          mode?: string | null
          out_of_hours_message?: string | null
          purpose?: string
          response_delay_seconds?: number
          restrict_topics?: boolean
          show_typing_indicator?: boolean
          sign_agent_name?: boolean
          smart_training_search?: boolean
          split_long_messages?: boolean
          temperature?: number | null
          updated_at?: string
          use_emojis?: boolean
          user_id?: string
          voice_response_enabled?: boolean
          website_url?: string | null
          working_days?: string | null
          working_hours_enabled?: boolean | null
          working_hours_end?: string | null
          working_hours_start?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_assistant_config_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_agents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_assistant_config_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_agents_public"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_budget_settings: {
        Row: {
          alert_threshold_pct: number
          auto_block_at_limit: boolean
          created_at: string
          id: string
          monthly_limit_usd: number
          notification_email: string | null
          period_start_day: number
          singleton: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          alert_threshold_pct?: number
          auto_block_at_limit?: boolean
          created_at?: string
          id?: string
          monthly_limit_usd?: number
          notification_email?: string | null
          period_start_day?: number
          singleton?: boolean
          updated_at?: string
        }
        Update: {
          alert_threshold_pct?: number
          auto_block_at_limit?: boolean
          created_at?: string
          id?: string
          monthly_limit_usd?: number
          notification_email?: string | null
          period_start_day?: number
          singleton?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      ai_conversations: {
        Row: {
          created_at: string
          id: string
          last_message_at: string
          model: string
          pinned: boolean
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          last_message_at?: string
          model?: string
          pinned?: boolean
          title?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          last_message_at?: string
          model?: string
          pinned?: boolean
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      ai_intents: {
        Row: {
          action_type: string
          action_value: string
          agent_id: string | null
          created_at: string
          description: string | null
          id: string
          intent_name: string
          is_active: boolean
          trigger_phrases: string[]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action_type?: string
          action_value?: string
          agent_id?: string | null
          created_at?: string
          description?: string | null
          id?: string
          intent_name: string
          is_active?: boolean
          trigger_phrases?: string[]
          user_id: string
        }
        Update: {
          action_type?: string
          action_value?: string
          agent_id?: string | null
          created_at?: string
          description?: string | null
          id?: string
          intent_name?: string
          is_active?: boolean
          trigger_phrases?: string[]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_intents_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_agents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_intents_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_agents_public"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_message_favorites: {
        Row: {
          content: string
          conversation_id: string | null
          created_at: string
          id: string
          message_id: string | null
          model: string | null
          notes: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          conversation_id?: string | null
          created_at?: string
          id?: string
          message_id?: string | null
          model?: string | null
          notes?: string | null
          user_id: string
        }
        Update: {
          content?: string
          conversation_id?: string | null
          created_at?: string
          id?: string
          message_id?: string | null
          model?: string | null
          notes?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_message_favorites_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "ai_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_messages: {
        Row: {
          attachments: NonNullable<Json>
          content: string
          conversation_id: string
          created_at: string
          id: string
          images: NonNullable<Json>
          role: string
        }
        ComputedFields: never
        Insert: {
          attachments?: NonNullable<Json>
          content?: string
          conversation_id: string
          created_at?: string
          id?: string
          images?: NonNullable<Json>
          role: string
        }
        Update: {
          attachments?: NonNullable<Json>
          content?: string
          conversation_id?: string
          created_at?: string
          id?: string
          images?: NonNullable<Json>
          role?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "ai_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_processing_logs: {
        Row: {
          agent_id: string | null
          created_at: string
          id: string
          metadata: Json | null
          percent: number | null
          progress_text: string | null
          run_id: string
          stage: string
          status: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          agent_id?: string | null
          created_at?: string
          id?: string
          metadata?: Json | null
          percent?: number | null
          progress_text?: string | null
          run_id: string
          stage: string
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          agent_id?: string | null
          created_at?: string
          id?: string
          metadata?: Json | null
          percent?: number | null
          progress_text?: string | null
          run_id?: string
          stage?: string
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      ai_prompt_templates: {
        Row: {
          category: string
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          prompt: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          prompt: string
          title: string
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          prompt?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      ai_training_documents: {
        Row: {
          agent_id: string | null
          content: string
          content_type: string
          created_at: string
          file_name: string | null
          file_size_bytes: number | null
          file_url: string | null
          id: string
          is_primary: boolean
          ocr_status: string
          ocr_text: string | null
          status: string
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          agent_id?: string | null
          content?: string
          content_type?: string
          created_at?: string
          file_name?: string | null
          file_size_bytes?: number | null
          file_url?: string | null
          id?: string
          is_primary?: boolean
          ocr_status?: string
          ocr_text?: string | null
          status?: string
          title: string
          user_id: string
        }
        Update: {
          agent_id?: string | null
          content?: string
          content_type?: string
          created_at?: string
          file_name?: string | null
          file_size_bytes?: number | null
          file_url?: string | null
          id?: string
          is_primary?: boolean
          ocr_status?: string
          ocr_text?: string | null
          status?: string
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_training_documents_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_agents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_training_documents_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_agents_public"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_usage_logs: {
        Row: {
          agent_id: string | null
          cache_creation_tokens: number
          cache_read_tokens: number
          conversation_id: string | null
          cost_usd: number
          created_at: string
          edge_function: string
          error: string | null
          event_type: string
          id: string
          input_tokens: number
          model: string | null
          output_tokens: number
          prompt_preview: string | null
          provider: string | null
          request_ms: number | null
          status: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          agent_id?: string | null
          cache_creation_tokens?: number
          cache_read_tokens?: number
          conversation_id?: string | null
          cost_usd?: number
          created_at?: string
          edge_function: string
          error?: string | null
          event_type?: string
          id?: string
          input_tokens?: number
          model?: string | null
          output_tokens?: number
          prompt_preview?: string | null
          provider?: string | null
          request_ms?: number | null
          status?: string
          user_id?: string | null
        }
        Update: {
          agent_id?: string | null
          cache_creation_tokens?: number
          cache_read_tokens?: number
          conversation_id?: string | null
          cost_usd?: number
          created_at?: string
          edge_function?: string
          error?: string | null
          event_type?: string
          id?: string
          input_tokens?: number
          model?: string | null
          output_tokens?: number
          prompt_preview?: string | null
          provider?: string | null
          request_ms?: number | null
          status?: string
          user_id?: string | null
        }
        Relationships: []
      }
      analises_contratos: {
        Row: {
          clausulas_risco: number | null
          created_at: string
          file_name: string
          file_size: number | null
          id: string
          nivel_risco: string | null
          resultado: string | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          clausulas_risco?: number | null
          created_at?: string
          file_name: string
          file_size?: number | null
          id?: string
          nivel_risco?: string | null
          resultado?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          clausulas_risco?: number | null
          created_at?: string
          file_name?: string
          file_size?: number | null
          id?: string
          nivel_risco?: string | null
          resultado?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      analises_ia: {
        Row: {
          assinatura: string | null
          chave: string
          colaborador_id: string | null
          conteudo: NonNullable<Json>
          criado_em: string
          criado_por: string | null
          data: string
          escopo: string
          id: string
          modelo: string | null
          origem: string
          retrato: Json | null
          status: string
          texto: string | null
          tipo: string
          tokens_entrada: number | null
          tokens_saida: number | null
        }
        ComputedFields: never
        Insert: {
          assinatura?: string | null
          chave: string
          colaborador_id?: string | null
          conteudo?: NonNullable<Json>
          criado_em?: string
          criado_por?: string | null
          data: string
          escopo: string
          id?: string
          modelo?: string | null
          origem?: string
          retrato?: Json | null
          status?: string
          texto?: string | null
          tipo?: string
          tokens_entrada?: number | null
          tokens_saida?: number | null
        }
        Update: {
          assinatura?: string | null
          chave?: string
          colaborador_id?: string | null
          conteudo?: NonNullable<Json>
          criado_em?: string
          criado_por?: string | null
          data?: string
          escopo?: string
          id?: string
          modelo?: string | null
          origem?: string
          retrato?: Json | null
          status?: string
          texto?: string | null
          tipo?: string
          tokens_entrada?: number | null
          tokens_saida?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "analises_ia_colaborador_id_fkey"
            columns: ["colaborador_id"]
            isOneToOne: false
            referencedRelation: "colaboradores_advbox"
            referencedColumns: ["id"]
          },
        ]
      }
      api_tokens: {
        Row: {
          ativo: boolean
          created_at: string
          expires_at: string | null
          id: string
          nome: string
          permissoes: string[]
          token: string
          ultimo_uso: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          created_at?: string
          expires_at?: string | null
          id?: string
          nome: string
          permissoes?: string[]
          token?: string
          ultimo_uso?: string | null
          user_id: string
        }
        Update: {
          ativo?: boolean
          created_at?: string
          expires_at?: string | null
          id?: string
          nome?: string
          permissoes?: string[]
          token?: string
          ultimo_uso?: string | null
          user_id?: string
        }
        Relationships: []
      }
      asaas_charge_status_history: {
        Row: {
          asaas_id: string
          created_at: string
          created_by: string | null
          detalhes: Json | null
          id: string
          lancamento_id: string | null
          origem: string
          paid_value: number | null
          payment_date: string | null
          payment_method: string | null
          status_anterior: string | null
          status_novo: string
          transaction_id: string | null
        }
        ComputedFields: never
        Insert: {
          asaas_id: string
          created_at?: string
          created_by?: string | null
          detalhes?: Json | null
          id?: string
          lancamento_id?: string | null
          origem: string
          paid_value?: number | null
          payment_date?: string | null
          payment_method?: string | null
          status_anterior?: string | null
          status_novo: string
          transaction_id?: string | null
        }
        Update: {
          asaas_id?: string
          created_at?: string
          created_by?: string | null
          detalhes?: Json | null
          id?: string
          lancamento_id?: string | null
          origem?: string
          paid_value?: number | null
          payment_date?: string | null
          payment_method?: string | null
          status_anterior?: string | null
          status_novo?: string
          transaction_id?: string | null
        }
        Relationships: []
      }
      asaas_charges: {
        Row: {
          asaas_customer_id: string | null
          asaas_id: string
          bank_slip_barcode: string | null
          bank_slip_url: string | null
          billing_type: string
          cancel_gateway_response: Json | null
          cancel_reason: string | null
          canceled_at: string | null
          canceled_by: string | null
          client_payment_date: string | null
          created_at: string
          created_by: string | null
          customer_cpf_cnpj: string | null
          customer_email: string | null
          customer_name: string | null
          customer_phone: string | null
          description: string | null
          digitable_line: string | null
          due_date: string
          external_reference: string | null
          gateway_missing: boolean
          generation_error: string | null
          generation_state: string
          id: string
          idempotency_key: string | null
          installment_count: number | null
          installment_id: string | null
          installment_number: number | null
          internal_customer_id: string | null
          internal_invoice_ref: string | null
          invoice_url: string | null
          last_sync_at: string | null
          last_synced_status: string | null
          last_validated_at: string | null
          net_value: number | null
          observations: string | null
          paid_value: number | null
          payment_date: string | null
          pdf_fingerprint: string | null
          pdf_storage_path: string | null
          pix_copia_cola: string | null
          pix_expiration_date: string | null
          pix_gerado_em: string | null
          pix_payload: string | null
          pix_qr_code: string | null
          pix_qr_image: string | null
          raw_payload: Json | null
          replaced_by_charge_id: string | null
          replaces_charge_id: string | null
          status: string
          transaction_receipt_url: string | null
          updated_at: string
          value: number
        }
        ComputedFields: never
        Insert: {
          asaas_customer_id?: string | null
          asaas_id: string
          bank_slip_barcode?: string | null
          bank_slip_url?: string | null
          billing_type: string
          cancel_gateway_response?: Json | null
          cancel_reason?: string | null
          canceled_at?: string | null
          canceled_by?: string | null
          client_payment_date?: string | null
          created_at?: string
          created_by?: string | null
          customer_cpf_cnpj?: string | null
          customer_email?: string | null
          customer_name?: string | null
          customer_phone?: string | null
          description?: string | null
          digitable_line?: string | null
          due_date: string
          external_reference?: string | null
          gateway_missing?: boolean
          generation_error?: string | null
          generation_state?: string
          id?: string
          idempotency_key?: string | null
          installment_count?: number | null
          installment_id?: string | null
          installment_number?: number | null
          internal_customer_id?: string | null
          internal_invoice_ref?: string | null
          invoice_url?: string | null
          last_sync_at?: string | null
          last_synced_status?: string | null
          last_validated_at?: string | null
          net_value?: number | null
          observations?: string | null
          paid_value?: number | null
          payment_date?: string | null
          pdf_fingerprint?: string | null
          pdf_storage_path?: string | null
          pix_copia_cola?: string | null
          pix_expiration_date?: string | null
          pix_gerado_em?: string | null
          pix_payload?: string | null
          pix_qr_code?: string | null
          pix_qr_image?: string | null
          raw_payload?: Json | null
          replaced_by_charge_id?: string | null
          replaces_charge_id?: string | null
          status?: string
          transaction_receipt_url?: string | null
          updated_at?: string
          value: number
        }
        Update: {
          asaas_customer_id?: string | null
          asaas_id?: string
          bank_slip_barcode?: string | null
          bank_slip_url?: string | null
          billing_type?: string
          cancel_gateway_response?: Json | null
          cancel_reason?: string | null
          canceled_at?: string | null
          canceled_by?: string | null
          client_payment_date?: string | null
          created_at?: string
          created_by?: string | null
          customer_cpf_cnpj?: string | null
          customer_email?: string | null
          customer_name?: string | null
          customer_phone?: string | null
          description?: string | null
          digitable_line?: string | null
          due_date?: string
          external_reference?: string | null
          gateway_missing?: boolean
          generation_error?: string | null
          generation_state?: string
          id?: string
          idempotency_key?: string | null
          installment_count?: number | null
          installment_id?: string | null
          installment_number?: number | null
          internal_customer_id?: string | null
          internal_invoice_ref?: string | null
          invoice_url?: string | null
          last_sync_at?: string | null
          last_synced_status?: string | null
          last_validated_at?: string | null
          net_value?: number | null
          observations?: string | null
          paid_value?: number | null
          payment_date?: string | null
          pdf_fingerprint?: string | null
          pdf_storage_path?: string | null
          pix_copia_cola?: string | null
          pix_expiration_date?: string | null
          pix_gerado_em?: string | null
          pix_payload?: string | null
          pix_qr_code?: string | null
          pix_qr_image?: string | null
          raw_payload?: Json | null
          replaced_by_charge_id?: string | null
          replaces_charge_id?: string | null
          status?: string
          transaction_receipt_url?: string | null
          updated_at?: string
          value?: number
        }
        Relationships: []
      }
      asaas_collection_messages: {
        Row: {
          asaas_id: string
          charge_id: string | null
          created_at: string
          error_detail: string | null
          id: string
          message_preview: string | null
          message_type: string
          phone: string | null
          sent_at: string
          status: string
        }
        ComputedFields: never
        Insert: {
          asaas_id: string
          charge_id?: string | null
          created_at?: string
          error_detail?: string | null
          id?: string
          message_preview?: string | null
          message_type: string
          phone?: string | null
          sent_at?: string
          status?: string
        }
        Update: {
          asaas_id?: string
          charge_id?: string | null
          created_at?: string
          error_detail?: string | null
          id?: string
          message_preview?: string | null
          message_type?: string
          phone?: string | null
          sent_at?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "asaas_collection_messages_charge_id_fkey"
            columns: ["charge_id"]
            isOneToOne: false
            referencedRelation: "asaas_charges"
            referencedColumns: ["id"]
          },
        ]
      }
      asaas_collection_settings: {
        Row: {
          channel: string
          enabled: boolean
          id: string
          reminder_days_after: number[]
          reminder_days_before: number[]
          send_interval_seconds: number
          send_on_due_date: boolean
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          channel?: string
          enabled?: boolean
          id?: string
          reminder_days_after?: number[]
          reminder_days_before?: number[]
          send_interval_seconds?: number
          send_on_due_date?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          channel?: string
          enabled?: boolean
          id?: string
          reminder_days_after?: number[]
          reminder_days_before?: number[]
          send_interval_seconds?: number
          send_on_due_date?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      asaas_collection_templates: {
        Row: {
          body: string
          id: string
          message_type: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          body: string
          id?: string
          message_type: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          body?: string
          id?: string
          message_type?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      asaas_customers: {
        Row: {
          asaas_id: string
          cpf_cnpj: string | null
          created_at: string
          email: string | null
          last_resolution_error: string | null
          last_synced_at: string
          mobile_phone: string | null
          name: string | null
          nf_envio_bloqueado: boolean
          phone: string | null
          raw_payload: Json | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          asaas_id: string
          cpf_cnpj?: string | null
          created_at?: string
          email?: string | null
          last_resolution_error?: string | null
          last_synced_at?: string
          mobile_phone?: string | null
          name?: string | null
          nf_envio_bloqueado?: boolean
          phone?: string | null
          raw_payload?: Json | null
          updated_at?: string
        }
        Update: {
          asaas_id?: string
          cpf_cnpj?: string | null
          created_at?: string
          email?: string | null
          last_resolution_error?: string | null
          last_synced_at?: string
          mobile_phone?: string | null
          name?: string | null
          nf_envio_bloqueado?: boolean
          phone?: string | null
          raw_payload?: Json | null
          updated_at?: string
        }
        Relationships: []
      }
      asaas_documento_log: {
        Row: {
          asaas_id: string | null
          created_at: string
          customer_name: string | null
          due_date: string | null
          duracao_ms: number | null
          id: string
          installment_id: string | null
          installment_number: number | null
          lancamento_id: string | null
          motivo: string | null
          operacao: string
          resultado: string
          status_gateway: string | null
          user_id: string | null
          value: number | null
        }
        ComputedFields: never
        Insert: {
          asaas_id?: string | null
          created_at?: string
          customer_name?: string | null
          due_date?: string | null
          duracao_ms?: number | null
          id?: string
          installment_id?: string | null
          installment_number?: number | null
          lancamento_id?: string | null
          motivo?: string | null
          operacao: string
          resultado: string
          status_gateway?: string | null
          user_id?: string | null
          value?: number | null
        }
        Update: {
          asaas_id?: string | null
          created_at?: string
          customer_name?: string | null
          due_date?: string | null
          duracao_ms?: number | null
          id?: string
          installment_id?: string | null
          installment_number?: number | null
          lancamento_id?: string | null
          motivo?: string | null
          operacao?: string
          resultado?: string
          status_gateway?: string | null
          user_id?: string | null
          value?: number | null
        }
        Relationships: []
      }
      asaas_payment_logs: {
        Row: {
          created_at: string
          error_message: string | null
          event_type: string
          id: string
          payload: Json | null
          status: string | null
          transfer_id: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message?: string | null
          event_type: string
          id?: string
          payload?: Json | null
          status?: string | null
          transfer_id?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          error_message?: string | null
          event_type?: string
          id?: string
          payload?: Json | null
          status?: string | null
          transfer_id?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "asaas_payment_logs_transfer_id_fkey"
            columns: ["transfer_id"]
            isOneToOne: false
            referencedRelation: "asaas_transfers"
            referencedColumns: ["id"]
          },
        ]
      }
      asaas_transfers: {
        Row: {
          account: string | null
          account_digit: string | null
          account_type: string | null
          agency: string | null
          asaas_transfer_id: string | null
          bank_code: string | null
          bank_name: string | null
          created_at: string
          created_by: string | null
          description: string | null
          effective_date: string | null
          error_message: string | null
          id: string
          pix_key: string | null
          pix_key_type: string | null
          pix_qrcode_payload: string | null
          pix_subtype: string | null
          raw_response: Json | null
          receipt_url: string | null
          recipient_cpf_cnpj: string | null
          recipient_name: string | null
          scheduled_date: string | null
          status: string
          transfer_type: string
          updated_at: string
          value: number
        }
        ComputedFields: never
        Insert: {
          account?: string | null
          account_digit?: string | null
          account_type?: string | null
          agency?: string | null
          asaas_transfer_id?: string | null
          bank_code?: string | null
          bank_name?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          effective_date?: string | null
          error_message?: string | null
          id?: string
          pix_key?: string | null
          pix_key_type?: string | null
          pix_qrcode_payload?: string | null
          pix_subtype?: string | null
          raw_response?: Json | null
          receipt_url?: string | null
          recipient_cpf_cnpj?: string | null
          recipient_name?: string | null
          scheduled_date?: string | null
          status?: string
          transfer_type: string
          updated_at?: string
          value: number
        }
        Update: {
          account?: string | null
          account_digit?: string | null
          account_type?: string | null
          agency?: string | null
          asaas_transfer_id?: string | null
          bank_code?: string | null
          bank_name?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          effective_date?: string | null
          error_message?: string | null
          id?: string
          pix_key?: string | null
          pix_key_type?: string | null
          pix_qrcode_payload?: string | null
          pix_subtype?: string | null
          raw_response?: Json | null
          receipt_url?: string | null
          recipient_cpf_cnpj?: string | null
          recipient_name?: string | null
          scheduled_date?: string | null
          status?: string
          transfer_type?: string
          updated_at?: string
          value?: number
        }
        Relationships: []
      }
      asaas_webhook_events: {
        Row: {
          asaas_payment_id: string | null
          error_message: string | null
          event_id: string | null
          event_type: string
          id: string
          payload: NonNullable<Json>
          processed: boolean
          received_at: string
        }
        ComputedFields: never
        Insert: {
          asaas_payment_id?: string | null
          error_message?: string | null
          event_id?: string | null
          event_type: string
          id?: string
          payload: NonNullable<Json>
          processed?: boolean
          received_at?: string
        }
        Update: {
          asaas_payment_id?: string | null
          error_message?: string | null
          event_id?: string | null
          event_type?: string
          id?: string
          payload?: NonNullable<Json>
          processed?: boolean
          received_at?: string
        }
        Relationships: []
      }
      assinatura_solicitacoes: {
        Row: {
          created_at: string
          created_by: string
          data_expiracao: string | null
          documento_assinado_url: string | null
          documento_nome: string
          documento_url: string
          id: string
          signatarios: NonNullable<Json>
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          data_expiracao?: string | null
          documento_assinado_url?: string | null
          documento_nome: string
          documento_url: string
          id?: string
          signatarios?: NonNullable<Json>
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          data_expiracao?: string | null
          documento_assinado_url?: string | null
          documento_nome?: string
          documento_url?: string
          id?: string
          signatarios?: NonNullable<Json>
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      atas_reuniao: {
        Row: {
          audio_url: string | null
          cliente_advbox_id: number | null
          cliente_nome: string | null
          conteudo_html: string | null
          conteudo_markdown: string
          created_at: string
          created_by: string | null
          data_reuniao: string | null
          duracao_segundos: number | null
          google_drive_file_id: string | null
          google_drive_file_name: string | null
          id: string
          origem: string
          participantes: NonNullable<Json>
          processo: string | null
          tactiq_meeting_id: string | null
          titulo: string
          transcricao_job_id: string | null
          transcricao_original: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          audio_url?: string | null
          cliente_advbox_id?: number | null
          cliente_nome?: string | null
          conteudo_html?: string | null
          conteudo_markdown?: string
          created_at?: string
          created_by?: string | null
          data_reuniao?: string | null
          duracao_segundos?: number | null
          google_drive_file_id?: string | null
          google_drive_file_name?: string | null
          id?: string
          origem?: string
          participantes?: NonNullable<Json>
          processo?: string | null
          tactiq_meeting_id?: string | null
          titulo: string
          transcricao_job_id?: string | null
          transcricao_original?: string | null
          updated_at?: string
        }
        Update: {
          audio_url?: string | null
          cliente_advbox_id?: number | null
          cliente_nome?: string | null
          conteudo_html?: string | null
          conteudo_markdown?: string
          created_at?: string
          created_by?: string | null
          data_reuniao?: string | null
          duracao_segundos?: number | null
          google_drive_file_id?: string | null
          google_drive_file_name?: string | null
          id?: string
          origem?: string
          participantes?: NonNullable<Json>
          processo?: string | null
          tactiq_meeting_id?: string | null
          titulo?: string
          transcricao_job_id?: string | null
          transcricao_original?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      avaliacao_ciclos: {
        Row: {
          created_at: string
          created_by: string
          descricao: string | null
          id: string
          instrucoes: string | null
          modelo: string
          nome: string
          periodo_fim: string
          periodo_inicio: string
          prazo_autoavaliacao: string | null
          prazo_feedback360: string | null
          prazo_gestor: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          descricao?: string | null
          id?: string
          instrucoes?: string | null
          modelo?: string
          nome: string
          periodo_fim: string
          periodo_inicio: string
          prazo_autoavaliacao?: string | null
          prazo_feedback360?: string | null
          prazo_gestor?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          descricao?: string | null
          id?: string
          instrucoes?: string | null
          modelo?: string
          nome?: string
          periodo_fim?: string
          periodo_inicio?: string
          prazo_autoavaliacao?: string | null
          prazo_feedback360?: string | null
          prazo_gestor?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      avaliacao_config: {
        Row: {
          google_review_url: string | null
          id: boolean
          logo_url: string | null
          mensagem_agradecimento: string
          nome_empresa: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          google_review_url?: string | null
          id?: boolean
          logo_url?: string | null
          mensagem_agradecimento?: string
          nome_empresa?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          google_review_url?: string | null
          id?: boolean
          logo_url?: string | null
          mensagem_agradecimento?: string
          nome_empresa?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      avaliacao_eventos: {
        Row: {
          created_at: string
          formulario_id: string
          id: string
          tipo: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          formulario_id: string
          id?: string
          tipo: string
        }
        Update: {
          created_at?: string
          formulario_id?: string
          id?: string
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "avaliacao_eventos_formulario_id_fkey"
            columns: ["formulario_id"]
            isOneToOne: false
            referencedRelation: "avaliacao_formularios"
            referencedColumns: ["id"]
          },
        ]
      }
      avaliacao_formularios: {
        Row: {
          ativo: boolean
          cor_primaria: string
          created_at: string
          created_by: string | null
          descricao: string | null
          id: string
          publicado: boolean
          slug: string | null
          titulo: string
          token_publico: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          cor_primaria?: string
          created_at?: string
          created_by?: string | null
          descricao?: string | null
          id?: string
          publicado?: boolean
          slug?: string | null
          titulo: string
          token_publico?: string
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          cor_primaria?: string
          created_at?: string
          created_by?: string | null
          descricao?: string | null
          id?: string
          publicado?: boolean
          slug?: string | null
          titulo?: string
          token_publico?: string
          updated_at?: string
        }
        Relationships: []
      }
      avaliacao_participantes: {
        Row: {
          ciclo_id: string
          created_at: string
          id: string
          papel: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ciclo_id: string
          created_at?: string
          id?: string
          papel?: string
          user_id: string
        }
        Update: {
          ciclo_id?: string
          created_at?: string
          id?: string
          papel?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "avaliacao_participantes_ciclo_id_fkey"
            columns: ["ciclo_id"]
            isOneToOne: false
            referencedRelation: "avaliacao_ciclos"
            referencedColumns: ["id"]
          },
        ]
      }
      avaliacao_pdis: {
        Row: {
          acao_sugerida: string
          area_melhoria: string
          avaliacao_id: string
          created_at: string
          id: string
          prazo: string | null
          recursos: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          acao_sugerida: string
          area_melhoria: string
          avaliacao_id: string
          created_at?: string
          id?: string
          prazo?: string | null
          recursos?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          acao_sugerida?: string
          area_melhoria?: string
          avaliacao_id?: string
          created_at?: string
          id?: string
          prazo?: string | null
          recursos?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "avaliacao_pdis_avaliacao_id_fkey"
            columns: ["avaliacao_id"]
            isOneToOne: false
            referencedRelation: "avaliacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      avaliacao_perguntas: {
        Row: {
          created_at: string
          formulario_id: string
          id: string
          obrigatoria: boolean
          opcoes: NonNullable<Json>
          ordem: number
          tipo: string
          titulo: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          formulario_id: string
          id?: string
          obrigatoria?: boolean
          opcoes?: NonNullable<Json>
          ordem?: number
          tipo?: string
          titulo: string
        }
        Update: {
          created_at?: string
          formulario_id?: string
          id?: string
          obrigatoria?: boolean
          opcoes?: NonNullable<Json>
          ordem?: number
          tipo?: string
          titulo?: string
        }
        Relationships: [
          {
            foreignKeyName: "avaliacao_perguntas_formulario_id_fkey"
            columns: ["formulario_id"]
            isOneToOne: false
            referencedRelation: "avaliacao_formularios"
            referencedColumns: ["id"]
          },
        ]
      }
      avaliacao_respostas: {
        Row: {
          created_at: string
          formulario_id: string
          id: string
          nome_cliente: string | null
          nota_media: number | null
          respostas: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          formulario_id: string
          id?: string
          nome_cliente?: string | null
          nota_media?: number | null
          respostas?: NonNullable<Json>
        }
        Update: {
          created_at?: string
          formulario_id?: string
          id?: string
          nome_cliente?: string | null
          nota_media?: number | null
          respostas?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "avaliacao_respostas_formulario_id_fkey"
            columns: ["formulario_id"]
            isOneToOne: false
            referencedRelation: "avaliacao_formularios"
            referencedColumns: ["id"]
          },
        ]
      }
      avaliacoes: {
        Row: {
          avaliado_id: string
          avaliador_id: string
          ciclo_id: string
          comentario_geral: string | null
          created_at: string
          id: string
          pontuacao_geral: number | null
          respostas: Json | null
          status: string
          tipo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avaliado_id: string
          avaliador_id: string
          ciclo_id: string
          comentario_geral?: string | null
          created_at?: string
          id?: string
          pontuacao_geral?: number | null
          respostas?: Json | null
          status?: string
          tipo?: string
          updated_at?: string
        }
        Update: {
          avaliado_id?: string
          avaliador_id?: string
          ciclo_id?: string
          comentario_geral?: string | null
          created_at?: string
          id?: string
          pontuacao_geral?: number | null
          respostas?: Json | null
          status?: string
          tipo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "avaliacoes_ciclo_id_fkey"
            columns: ["ciclo_id"]
            isOneToOne: false
            referencedRelation: "avaliacao_ciclos"
            referencedColumns: ["id"]
          },
        ]
      }
      backup_logs: {
        Row: {
          created_at: string
          error_msg: string | null
          finished_at: string | null
          id: string
          location_url: string | null
          size_bytes: number | null
          started_at: string
          status: string
          tipo: string
          triggered_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_msg?: string | null
          finished_at?: string | null
          id?: string
          location_url?: string | null
          size_bytes?: number | null
          started_at?: string
          status?: string
          tipo: string
          triggered_by?: string | null
        }
        Update: {
          created_at?: string
          error_msg?: string | null
          finished_at?: string | null
          id?: string
          location_url?: string | null
          size_bytes?: number | null
          started_at?: string
          status?: string
          tipo?: string
          triggered_by?: string | null
        }
        Relationships: []
      }
      base_clientes: {
        Row: {
          codigo_origem: string | null
          cpf: string | null
          created_at: string
          id: string
          nome: string
          nome_normalizado: string
          observacoes: string | null
          outras_grafias: string[]
          pendente_conferencia: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          codigo_origem?: string | null
          cpf?: string | null
          created_at?: string
          id?: string
          nome: string
          nome_normalizado: string
          observacoes?: string | null
          outras_grafias?: string[]
          pendente_conferencia?: boolean
          updated_at?: string
        }
        Update: {
          codigo_origem?: string | null
          cpf?: string | null
          created_at?: string
          id?: string
          nome?: string
          nome_normalizado?: string
          observacoes?: string | null
          outras_grafias?: string[]
          pendente_conferencia?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      base_import_log: {
        Row: {
          acao: string
          created_at: string
          destino_id: string | null
          detalhe: string | null
          entidade: string
          id: string
          origem_id: string | null
          run_id: string
        }
        ComputedFields: never
        Insert: {
          acao: string
          created_at?: string
          destino_id?: string | null
          detalhe?: string | null
          entidade: string
          id?: string
          origem_id?: string | null
          run_id: string
        }
        Update: {
          acao?: string
          created_at?: string
          destino_id?: string | null
          detalhe?: string | null
          entidade?: string
          id?: string
          origem_id?: string | null
          run_id?: string
        }
        Relationships: []
      }
      base_processos: {
        Row: {
          ano_autuacao: number | null
          categorias: string[]
          cliente_id: string | null
          cnj_digitos: string
          comarca: string | null
          created_at: string
          data_autuacao: string | null
          datas_sem_ano: string | null
          expediente: string | null
          id: string
          motivo_quarentena: string | null
          numero_processo: string | null
          observacoes: string | null
          pendencias: string | null
          prazo: string | null
          quarentena: boolean
          raw: Json | null
          secao: string | null
          situacao: string | null
          status_providencia: string | null
          tipo_beneficio: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ano_autuacao?: number | null
          categorias?: string[]
          cliente_id?: string | null
          cnj_digitos: string
          comarca?: string | null
          created_at?: string
          data_autuacao?: string | null
          datas_sem_ano?: string | null
          expediente?: string | null
          id?: string
          motivo_quarentena?: string | null
          numero_processo?: string | null
          observacoes?: string | null
          pendencias?: string | null
          prazo?: string | null
          quarentena?: boolean
          raw?: Json | null
          secao?: string | null
          situacao?: string | null
          status_providencia?: string | null
          tipo_beneficio?: string | null
          updated_at?: string
        }
        Update: {
          ano_autuacao?: number | null
          categorias?: string[]
          cliente_id?: string | null
          cnj_digitos?: string
          comarca?: string | null
          created_at?: string
          data_autuacao?: string | null
          datas_sem_ano?: string | null
          expediente?: string | null
          id?: string
          motivo_quarentena?: string | null
          numero_processo?: string | null
          observacoes?: string | null
          pendencias?: string | null
          prazo?: string | null
          quarentena?: boolean
          raw?: Json | null
          secao?: string | null
          situacao?: string | null
          status_providencia?: string | null
          tipo_beneficio?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "base_processos_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "base_clientes"
            referencedColumns: ["id"]
          },
        ]
      }
      birthday_automation_settings: {
        Row: {
          auto_enabled: boolean
          created_at: string
          id: string
          include_failures: boolean
          include_no_phone: boolean
          include_sent: boolean
          max_retries: number
          report_enabled: boolean
          report_when_empty: boolean
          retry_interval_minutes: number
          send_time: string
          timezone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auto_enabled?: boolean
          created_at?: string
          id?: string
          include_failures?: boolean
          include_no_phone?: boolean
          include_sent?: boolean
          max_retries?: number
          report_enabled?: boolean
          report_when_empty?: boolean
          retry_interval_minutes?: number
          send_time?: string
          timezone?: string
          updated_at?: string
        }
        Update: {
          auto_enabled?: boolean
          created_at?: string
          id?: string
          include_failures?: boolean
          include_no_phone?: boolean
          include_sent?: boolean
          max_retries?: number
          report_enabled?: boolean
          report_when_empty?: boolean
          retry_interval_minutes?: number
          send_time?: string
          timezone?: string
          updated_at?: string
        }
        Relationships: []
      }
      birthday_daily_runs: {
        Row: {
          created_at: string
          details: Json | null
          finished_at: string | null
          id: string
          report_group_ids: string[]
          report_sent: boolean
          run_date: string
          started_at: string
          status: string
          total_failed: number
          total_found: number
          total_invalid: number
          total_no_phone: number
          total_sent: number
          triggered_by: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          details?: Json | null
          finished_at?: string | null
          id?: string
          report_group_ids?: string[]
          report_sent?: boolean
          run_date?: string
          started_at?: string
          status?: string
          total_failed?: number
          total_found?: number
          total_invalid?: number
          total_no_phone?: number
          total_sent?: number
          triggered_by?: string
        }
        Update: {
          created_at?: string
          details?: Json | null
          finished_at?: string | null
          id?: string
          report_group_ids?: string[]
          report_sent?: boolean
          run_date?: string
          started_at?: string
          status?: string
          total_failed?: number
          total_found?: number
          total_invalid?: number
          total_no_phone?: number
          total_sent?: number
          triggered_by?: string
        }
        Relationships: []
      }
      birthday_greetings_log: {
        Row: {
          client_id: number | null
          client_name: string
          client_phone: string
          created_at: string | null
          error_message: string | null
          id: string
          sent_by: string | null
          sent_date: string
          sent_type: string
          status: string
        }
        ComputedFields: never
        Insert: {
          client_id?: number | null
          client_name: string
          client_phone: string
          created_at?: string | null
          error_message?: string | null
          id?: string
          sent_by?: string | null
          sent_date?: string
          sent_type?: string
          status?: string
        }
        Update: {
          client_id?: number | null
          client_name?: string
          client_phone?: string
          created_at?: string | null
          error_message?: string | null
          id?: string
          sent_by?: string | null
          sent_date?: string
          sent_type?: string
          status?: string
        }
        Relationships: []
      }
      birthday_message_templates: {
        Row: {
          created_at: string | null
          created_by: string | null
          id: string
          is_default: boolean | null
          message: string
          name: string
          updated_at: string | null
          video_url: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          created_by?: string | null
          id?: string
          is_default?: boolean | null
          message: string
          name: string
          updated_at?: string | null
          video_url?: string | null
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          id?: string
          is_default?: boolean | null
          message?: string
          name?: string
          updated_at?: string | null
          video_url?: string | null
        }
        Relationships: []
      }
      birthday_report_groups: {
        Row: {
          active: boolean
          created_at: string
          group_id: string
          group_name: string | null
          id: string
          participants_count: number | null
          selected_at: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          group_id: string
          group_name?: string | null
          id?: string
          participants_count?: number | null
          selected_at?: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          group_id?: string
          group_name?: string | null
          id?: string
          participants_count?: number | null
          selected_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      cartas_notificacoes: {
        Row: {
          conteudo: string | null
          created_at: string
          created_by: string
          destinatario_cpf_cnpj: string | null
          destinatario_endereco: string | null
          destinatario_nome: string
          id: string
          processo_referencia: string | null
          remetente_nome: string | null
          status: string
          template_tipo: string
          titulo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          conteudo?: string | null
          created_at?: string
          created_by: string
          destinatario_cpf_cnpj?: string | null
          destinatario_endereco?: string | null
          destinatario_nome: string
          id?: string
          processo_referencia?: string | null
          remetente_nome?: string | null
          status?: string
          template_tipo?: string
          titulo: string
          updated_at?: string
        }
        Update: {
          conteudo?: string | null
          created_at?: string
          created_by?: string
          destinatario_cpf_cnpj?: string | null
          destinatario_endereco?: string | null
          destinatario_nome?: string
          id?: string
          processo_referencia?: string | null
          remetente_nome?: string | null
          status?: string
          template_tipo?: string
          titulo?: string
          updated_at?: string
        }
        Relationships: []
      }
      centros_custo: {
        Row: {
          ativo: boolean
          created_at: string
          created_by: string
          descricao: string | null
          id: string
          nome: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          created_at?: string
          created_by: string
          descricao?: string | null
          id?: string
          nome: string
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          created_at?: string
          created_by?: string
          descricao?: string | null
          id?: string
          nome?: string
          updated_at?: string
        }
        Relationships: []
      }
      client_documents: {
        Row: {
          created_at: string
          description: string | null
          file_name: string
          file_size: number | null
          file_type: string | null
          file_url: string
          id: string
          processo_id: string
          uploaded_by: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          file_name: string
          file_size?: number | null
          file_type?: string | null
          file_url: string
          id?: string
          processo_id: string
          uploaded_by: string
        }
        Update: {
          created_at?: string
          description?: string | null
          file_name?: string
          file_size?: number | null
          file_type?: string | null
          file_url?: string
          id?: string
          processo_id?: string
          uploaded_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_documents_processo_id_fkey"
            columns: ["processo_id"]
            isOneToOne: false
            referencedRelation: "processos"
            referencedColumns: ["id"]
          },
        ]
      }
      client_messages: {
        Row: {
          content: string
          created_at: string
          id: string
          processo_id: string | null
          read_at: string | null
          recipient_id: string | null
          reply_to_message_id: string | null
          sender_id: string
          sender_type: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          processo_id?: string | null
          read_at?: string | null
          recipient_id?: string | null
          reply_to_message_id?: string | null
          sender_id: string
          sender_type?: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          processo_id?: string | null
          read_at?: string | null
          recipient_id?: string | null
          reply_to_message_id?: string | null
          sender_id?: string
          sender_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_messages_processo_id_fkey"
            columns: ["processo_id"]
            isOneToOne: false
            referencedRelation: "processos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_messages_reply_to_message_id_fkey"
            columns: ["reply_to_message_id"]
            isOneToOne: false
            referencedRelation: "client_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      cobranca_contatos: {
        Row: {
          cobranca_id: string
          created_at: string
          data_contato: string
          id: string
          responsavel_id: string
          resumo: string
          tipo: string
        }
        ComputedFields: never
        Insert: {
          cobranca_id: string
          created_at?: string
          data_contato?: string
          id?: string
          responsavel_id: string
          resumo: string
          tipo?: string
        }
        Update: {
          cobranca_id?: string
          created_at?: string
          data_contato?: string
          id?: string
          responsavel_id?: string
          resumo?: string
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "cobranca_contatos_cobranca_id_fkey"
            columns: ["cobranca_id"]
            isOneToOne: false
            referencedRelation: "cobrancas"
            referencedColumns: ["id"]
          },
        ]
      }
      cobrancas: {
        Row: {
          conta_id: string
          created_at: string
          created_by: string
          etapa_atual: string
          id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          conta_id: string
          created_at?: string
          created_by: string
          etapa_atual?: string
          id?: string
          status?: string
          updated_at?: string
        }
        Update: {
          conta_id?: string
          created_at?: string
          created_by?: string
          etapa_atual?: string
          id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cobrancas_conta_id_fkey"
            columns: ["conta_id"]
            isOneToOne: false
            referencedRelation: "contas_financeiras"
            referencedColumns: ["id"]
          },
        ]
      }
      colaboradores_advbox: {
        Row: {
          advbox_ativo: boolean
          advbox_user_id: number | null
          advbox_vinculo_origem: string | null
          ativo: boolean | null
          cargo: string | null
          cpf: string | null
          created_at: string | null
          email: string | null
          id: string
          intranet_ativo: boolean
          intranet_user_id: string | null
          last_sync_at: string | null
          nome: string | null
          receber_alertas: boolean | null
          setor: string | null
          updated_at: string | null
          vinculo_confirmado: boolean
          vinculo_origem: string | null
          whatsapp: string | null
          whatsapp_origem: string | null
        }
        ComputedFields: never
        Insert: {
          advbox_ativo?: boolean
          advbox_user_id?: number | null
          advbox_vinculo_origem?: string | null
          ativo?: boolean | null
          cargo?: string | null
          cpf?: string | null
          created_at?: string | null
          email?: string | null
          id?: string
          intranet_ativo?: boolean
          intranet_user_id?: string | null
          last_sync_at?: string | null
          nome?: string | null
          receber_alertas?: boolean | null
          setor?: string | null
          updated_at?: string | null
          vinculo_confirmado?: boolean
          vinculo_origem?: string | null
          whatsapp?: string | null
          whatsapp_origem?: string | null
        }
        Update: {
          advbox_ativo?: boolean
          advbox_user_id?: number | null
          advbox_vinculo_origem?: string | null
          ativo?: boolean | null
          cargo?: string | null
          cpf?: string | null
          created_at?: string | null
          email?: string | null
          id?: string
          intranet_ativo?: boolean
          intranet_user_id?: string | null
          last_sync_at?: string | null
          nome?: string | null
          receber_alertas?: boolean | null
          setor?: string | null
          updated_at?: string | null
          vinculo_confirmado?: boolean
          vinculo_origem?: string | null
          whatsapp?: string | null
          whatsapp_origem?: string | null
        }
        Relationships: []
      }
      collection_logs: {
        Row: {
          amount: number
          client_name: string
          client_phone: string
          created_at: string
          due_date: string | null
          error_message: string | null
          id: string
          sent_by: string | null
          sent_type: string
          status: string
          transaction_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount?: number
          client_name: string
          client_phone: string
          created_at?: string
          due_date?: string | null
          error_message?: string | null
          id?: string
          sent_by?: string | null
          sent_type?: string
          status?: string
          transaction_id?: string | null
        }
        Update: {
          amount?: number
          client_name?: string
          client_phone?: string
          created_at?: string
          due_date?: string | null
          error_message?: string | null
          id?: string
          sent_by?: string | null
          sent_type?: string
          status?: string
          transaction_id?: string | null
        }
        Relationships: []
      }
      comercial_automacoes: {
        Row: {
          acoes: NonNullable<Json>
          ativo: boolean
          condicoes: NonNullable<Json>
          created_at: string
          created_by: string | null
          descricao: string | null
          gatilho: string
          id: string
          nome: string
          total_execucoes: number
          ultima_execucao: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          acoes?: NonNullable<Json>
          ativo?: boolean
          condicoes?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          descricao?: string | null
          gatilho: string
          id?: string
          nome: string
          total_execucoes?: number
          ultima_execucao?: string | null
          updated_at?: string
        }
        Update: {
          acoes?: NonNullable<Json>
          ativo?: boolean
          condicoes?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          descricao?: string | null
          gatilho?: string
          id?: string
          nome?: string
          total_execucoes?: number
          ultima_execucao?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      comercial_automacoes_logs: {
        Row: {
          alvo_id: string | null
          alvo_tipo: string | null
          automacao_id: string | null
          detalhes: Json | null
          erro: string | null
          executed_at: string
          id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          alvo_id?: string | null
          alvo_tipo?: string | null
          automacao_id?: string | null
          detalhes?: Json | null
          erro?: string | null
          executed_at?: string
          id?: string
          status: string
        }
        Update: {
          alvo_id?: string | null
          alvo_tipo?: string | null
          automacao_id?: string | null
          detalhes?: Json | null
          erro?: string | null
          executed_at?: string
          id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "comercial_automacoes_logs_automacao_id_fkey"
            columns: ["automacao_id"]
            isOneToOne: false
            referencedRelation: "comercial_automacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      contas_financeiras: {
        Row: {
          asaas_cobranca_id: string | null
          asaas_link_boleto: string | null
          asaas_link_pix: string | null
          centro_custo_id: string | null
          cliente_fornecedor: string | null
          cliente_id: string | null
          created_at: string
          created_by: string
          data_pagamento: string | null
          data_vencimento: string
          descricao: string
          id: string
          observacoes: string | null
          status: string
          tipo: string
          updated_at: string
          valor: number
        }
        ComputedFields: never
        Insert: {
          asaas_cobranca_id?: string | null
          asaas_link_boleto?: string | null
          asaas_link_pix?: string | null
          centro_custo_id?: string | null
          cliente_fornecedor?: string | null
          cliente_id?: string | null
          created_at?: string
          created_by: string
          data_pagamento?: string | null
          data_vencimento: string
          descricao: string
          id?: string
          observacoes?: string | null
          status?: string
          tipo?: string
          updated_at?: string
          valor?: number
        }
        Update: {
          asaas_cobranca_id?: string | null
          asaas_link_boleto?: string | null
          asaas_link_pix?: string | null
          centro_custo_id?: string | null
          cliente_fornecedor?: string | null
          cliente_id?: string | null
          created_at?: string
          created_by?: string
          data_pagamento?: string | null
          data_vencimento?: string
          descricao?: string
          id?: string
          observacoes?: string | null
          status?: string
          tipo?: string
          updated_at?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "contas_financeiras_centro_custo_id_fkey"
            columns: ["centro_custo_id"]
            isOneToOne: false
            referencedRelation: "centros_custo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contas_financeiras_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "crm_clientes"
            referencedColumns: ["id"]
          },
        ]
      }
      contratos_gerados: {
        Row: {
          conteudo_final: string | null
          created_at: string
          created_by: string
          dados: NonNullable<Json>
          id: string
          status: string
          template_id: string | null
          template_nome: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          conteudo_final?: string | null
          created_at?: string
          created_by: string
          dados?: NonNullable<Json>
          id?: string
          status?: string
          template_id?: string | null
          template_nome: string
          updated_at?: string
        }
        Update: {
          conteudo_final?: string | null
          created_at?: string
          created_by?: string
          dados?: NonNullable<Json>
          id?: string
          status?: string
          template_id?: string | null
          template_nome?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "contratos_gerados_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "templates_contratos"
            referencedColumns: ["id"]
          },
        ]
      }
      contratos_honorarios: {
        Row: {
          clausulas: NonNullable<Json>
          cliente_cpf_cnpj: string | null
          cliente_endereco: string | null
          cliente_id: string | null
          cliente_nome: string
          created_at: string
          created_by: string
          forma_pagamento: string | null
          id: string
          modelo: string
          observacoes: string | null
          status: string
          updated_at: string
          valor_honorarios: number
        }
        ComputedFields: never
        Insert: {
          clausulas?: NonNullable<Json>
          cliente_cpf_cnpj?: string | null
          cliente_endereco?: string | null
          cliente_id?: string | null
          cliente_nome: string
          created_at?: string
          created_by: string
          forma_pagamento?: string | null
          id?: string
          modelo?: string
          observacoes?: string | null
          status?: string
          updated_at?: string
          valor_honorarios?: number
        }
        Update: {
          clausulas?: NonNullable<Json>
          cliente_cpf_cnpj?: string | null
          cliente_endereco?: string | null
          cliente_id?: string | null
          cliente_nome?: string
          created_at?: string
          created_by?: string
          forma_pagamento?: string | null
          id?: string
          modelo?: string
          observacoes?: string | null
          status?: string
          updated_at?: string
          valor_honorarios?: number
        }
        Relationships: [
          {
            foreignKeyName: "contratos_honorarios_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "crm_clientes"
            referencedColumns: ["id"]
          },
        ]
      }
      conversation_assignees: {
        Row: {
          assigned_at: string
          conversation_id: string
          id: string
          user_id: string
          user_name: string
        }
        ComputedFields: never
        Insert: {
          assigned_at?: string
          conversation_id: string
          id?: string
          user_id: string
          user_name: string
        }
        Update: {
          assigned_at?: string
          conversation_id?: string
          id?: string
          user_id?: string
          user_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversation_assignees_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "commercial_wa_conversations"
            referencedColumns: ["lead_id"]
          },
          {
            foreignKeyName: "conversation_assignees_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "commercial_wa_messages"
            referencedColumns: ["lead_id"]
          },
          {
            foreignKeyName: "conversation_assignees_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      conversation_participants: {
        Row: {
          conversation_id: string
          id: string
          joined_at: string
          last_read_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          conversation_id: string
          id?: string
          joined_at?: string
          last_read_at?: string
          user_id: string
        }
        Update: {
          conversation_id?: string
          id?: string
          joined_at?: string
          last_read_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversation_participants_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          created_at: string
          created_by: string
          id: string
          is_group: boolean
          name: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          id?: string
          is_group?: boolean
          name?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          is_group?: boolean
          name?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      copa_escala_limpeza: {
        Row: {
          concluida: boolean
          created_at: string
          created_by: string
          data: string
          data_conclusao: string | null
          id: string
          observacoes: string | null
          responsavel_id: string
          turno: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          concluida?: boolean
          created_at?: string
          created_by: string
          data: string
          data_conclusao?: string | null
          id?: string
          observacoes?: string | null
          responsavel_id: string
          turno?: string
          updated_at?: string
        }
        Update: {
          concluida?: boolean
          created_at?: string
          created_by?: string
          data?: string
          data_conclusao?: string | null
          id?: string
          observacoes?: string | null
          responsavel_id?: string
          turno?: string
          updated_at?: string
        }
        Relationships: []
      }
      copa_insumos: {
        Row: {
          ativo: boolean
          created_at: string
          created_by: string
          id: string
          localizacao: string | null
          nome: string
          quantidade_estoque: number
          quantidade_minima: number
          unidade_medida: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          created_at?: string
          created_by: string
          id?: string
          localizacao?: string | null
          nome: string
          quantidade_estoque?: number
          quantidade_minima?: number
          unidade_medida?: string
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          created_at?: string
          created_by?: string
          id?: string
          localizacao?: string | null
          nome?: string
          quantidade_estoque?: number
          quantidade_minima?: number
          unidade_medida?: string
          updated_at?: string
        }
        Relationships: []
      }
      copa_solicitacoes_reposicao: {
        Row: {
          created_at: string
          data_aprovacao: string | null
          id: string
          insumo_id: string
          observacoes: string | null
          quantidade_solicitada: number
          status: string
          updated_at: string
          usuario_solicitante_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          data_aprovacao?: string | null
          id?: string
          insumo_id: string
          observacoes?: string | null
          quantidade_solicitada: number
          status?: string
          updated_at?: string
          usuario_solicitante_id: string
        }
        Update: {
          created_at?: string
          data_aprovacao?: string | null
          id?: string
          insumo_id?: string
          observacoes?: string | null
          quantidade_solicitada?: number
          status?: string
          updated_at?: string
          usuario_solicitante_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "copa_solicitacoes_reposicao_insumo_id_fkey"
            columns: ["insumo_id"]
            isOneToOne: false
            referencedRelation: "copa_insumos"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_clientes: {
        Row: {
          cargo_contato: string | null
          contato_principal: string | null
          cpf_cnpj: string | null
          cpf_digits: string | null
          created_at: string
          created_by: string
          email: string | null
          endereco: string | null
          id: string
          nome: string
          observacoes: string | null
          status: string
          telefone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cargo_contato?: string | null
          contato_principal?: string | null
          cpf_cnpj?: string | null
          cpf_digits?: never
          created_at?: string
          created_by: string
          email?: string | null
          endereco?: string | null
          id?: string
          nome: string
          observacoes?: string | null
          status?: string
          telefone?: string | null
          updated_at?: string
        }
        Update: {
          cargo_contato?: string | null
          contato_principal?: string | null
          cpf_cnpj?: string | null
          cpf_digits?: never
          created_at?: string
          created_by?: string
          email?: string | null
          endereco?: string | null
          id?: string
          nome?: string
          observacoes?: string | null
          status?: string
          telefone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      crm_followups: {
        Row: {
          agendado_para: string
          automatico: boolean
          concluido_em: string | null
          concluido_por: string | null
          criado_em: string
          criado_por: string | null
          etapa: string | null
          id: string
          lead_id: string
          lembrete_em: string | null
          mensagem: string | null
          motivo: string | null
          observacao: string | null
          origem: string
          responsavel_id: string | null
          resposta_id: string | null
          status: string
          tentativas: number
        }
        ComputedFields: never
        Insert: {
          agendado_para: string
          automatico?: boolean
          concluido_em?: string | null
          concluido_por?: string | null
          criado_em?: string
          criado_por?: string | null
          etapa?: string | null
          id?: string
          lead_id: string
          lembrete_em?: string | null
          mensagem?: string | null
          motivo?: string | null
          observacao?: string | null
          origem?: string
          responsavel_id?: string | null
          resposta_id?: string | null
          status?: string
          tentativas?: number
        }
        Update: {
          agendado_para?: string
          automatico?: boolean
          concluido_em?: string | null
          concluido_por?: string | null
          criado_em?: string
          criado_por?: string | null
          etapa?: string | null
          id?: string
          lead_id?: string
          lembrete_em?: string | null
          mensagem?: string | null
          motivo?: string | null
          observacao?: string | null
          origem?: string
          responsavel_id?: string | null
          resposta_id?: string | null
          status?: string
          tentativas?: number
        }
        Relationships: [
          {
            foreignKeyName: "crm_followups_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "crm_leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_followups_resposta_id_fkey"
            columns: ["resposta_id"]
            isOneToOne: false
            referencedRelation: "wa_respostas_rapidas"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_funil_config: {
        Row: {
          ativo: boolean
          atualizado_em: string
          atualizado_por: string | null
          dias_followup_2: number
          dias_followup_3: number
          dias_reativacao: number
          envio_automatico: boolean
          etapa_retorno: string
          etapas_monitoradas: string[]
          hora_envio_fim: string
          hora_envio_inicio: string
          horas_followup_1: number
          id: number
          resposta_followup_1: string | null
          resposta_followup_2: string | null
          resposta_followup_3: string | null
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          atualizado_em?: string
          atualizado_por?: string | null
          dias_followup_2?: number
          dias_followup_3?: number
          dias_reativacao?: number
          envio_automatico?: boolean
          etapa_retorno?: string
          etapas_monitoradas?: string[]
          hora_envio_fim?: string
          hora_envio_inicio?: string
          horas_followup_1?: number
          id?: number
          resposta_followup_1?: string | null
          resposta_followup_2?: string | null
          resposta_followup_3?: string | null
        }
        Update: {
          ativo?: boolean
          atualizado_em?: string
          atualizado_por?: string | null
          dias_followup_2?: number
          dias_followup_3?: number
          dias_reativacao?: number
          envio_automatico?: boolean
          etapa_retorno?: string
          etapas_monitoradas?: string[]
          hora_envio_fim?: string
          hora_envio_inicio?: string
          horas_followup_1?: number
          id?: number
          resposta_followup_1?: string | null
          resposta_followup_2?: string | null
          resposta_followup_3?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "crm_funil_config_resposta_followup_1_fkey"
            columns: ["resposta_followup_1"]
            isOneToOne: false
            referencedRelation: "wa_respostas_rapidas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_funil_config_resposta_followup_2_fkey"
            columns: ["resposta_followup_2"]
            isOneToOne: false
            referencedRelation: "wa_respostas_rapidas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_funil_config_resposta_followup_3_fkey"
            columns: ["resposta_followup_3"]
            isOneToOne: false
            referencedRelation: "wa_respostas_rapidas"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_interacoes: {
        Row: {
          assunto: string
          cliente_id: string
          created_at: string
          data: string
          id: string
          observacoes: string | null
          responsavel_id: string
          tipo: string
        }
        ComputedFields: never
        Insert: {
          assunto: string
          cliente_id: string
          created_at?: string
          data?: string
          id?: string
          observacoes?: string | null
          responsavel_id: string
          tipo?: string
        }
        Update: {
          assunto?: string
          cliente_id?: string
          created_at?: string
          data?: string
          id?: string
          observacoes?: string | null
          responsavel_id?: string
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "crm_interacoes_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "crm_clientes"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_lead_exclusions: {
        Row: {
          created_at: string
          deleted_by: string | null
          id: string
          lead_id: string | null
          nome: string | null
          telefone: string | null
          whatsapp_conversation_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deleted_by?: string | null
          id?: string
          lead_id?: string | null
          nome?: string | null
          telefone?: string | null
          whatsapp_conversation_id?: string | null
        }
        Update: {
          created_at?: string
          deleted_by?: string | null
          id?: string
          lead_id?: string | null
          nome?: string | null
          telefone?: string | null
          whatsapp_conversation_id?: string | null
        }
        Relationships: []
      }
      crm_lead_interacoes: {
        Row: {
          created_at: string
          descricao: string
          id: string
          lead_id: string
          responsavel_id: string
          tipo: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          descricao: string
          id?: string
          lead_id: string
          responsavel_id: string
          tipo?: string
        }
        Update: {
          created_at?: string
          descricao?: string
          id?: string
          lead_id?: string
          responsavel_id?: string
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "crm_lead_interacoes_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "crm_leads"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_lead_stage_history: {
        Row: {
          changed_by: string | null
          created_at: string
          from_stage: string | null
          id: string
          lead_id: string
          source: string
          to_stage: string | null
        }
        ComputedFields: never
        Insert: {
          changed_by?: string | null
          created_at?: string
          from_stage?: string | null
          id?: string
          lead_id: string
          source?: string
          to_stage?: string | null
        }
        Update: {
          changed_by?: string | null
          created_at?: string
          from_stage?: string | null
          id?: string
          lead_id?: string
          source?: string
          to_stage?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "crm_lead_stage_history_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "crm_leads"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_leads: {
        Row: {
          ai_last_reason: string | null
          ai_moved_at: string | null
          ai_paused: boolean
          ai_suggestion: Json | null
          created_at: string
          created_by: string
          email: string | null
          etapa: string
          id: string
          last_message_at: string | null
          last_message_preview: string | null
          manual_override_at: string | null
          manual_stage_override: boolean
          meta_ads_campaign: string | null
          nome: string
          observacoes: string | null
          origem: string
          pontuacao: number
          profile_picture_url: string | null
          responsavel_id: string | null
          stage_change_source: string
          stage_updated_at: string | null
          stage_updated_by: string | null
          status: string
          telefone: string | null
          updated_at: string
          whatsapp_conversation_id: string | null
        }
        ComputedFields: never
        Insert: {
          ai_last_reason?: string | null
          ai_moved_at?: string | null
          ai_paused?: boolean
          ai_suggestion?: Json | null
          created_at?: string
          created_by: string
          email?: string | null
          etapa?: string
          id?: string
          last_message_at?: string | null
          last_message_preview?: string | null
          manual_override_at?: string | null
          manual_stage_override?: boolean
          meta_ads_campaign?: string | null
          nome: string
          observacoes?: string | null
          origem?: string
          pontuacao?: number
          profile_picture_url?: string | null
          responsavel_id?: string | null
          stage_change_source?: string
          stage_updated_at?: string | null
          stage_updated_by?: string | null
          status?: string
          telefone?: string | null
          updated_at?: string
          whatsapp_conversation_id?: string | null
        }
        Update: {
          ai_last_reason?: string | null
          ai_moved_at?: string | null
          ai_paused?: boolean
          ai_suggestion?: Json | null
          created_at?: string
          created_by?: string
          email?: string | null
          etapa?: string
          id?: string
          last_message_at?: string | null
          last_message_preview?: string | null
          manual_override_at?: string | null
          manual_stage_override?: boolean
          meta_ads_campaign?: string | null
          nome?: string
          observacoes?: string | null
          origem?: string
          pontuacao?: number
          profile_picture_url?: string | null
          responsavel_id?: string | null
          stage_change_source?: string
          stage_updated_at?: string | null
          stage_updated_by?: string | null
          status?: string
          telefone?: string | null
          updated_at?: string
          whatsapp_conversation_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "crm_leads_whatsapp_conversation_id_fkey"
            columns: ["whatsapp_conversation_id"]
            isOneToOne: false
            referencedRelation: "commercial_wa_conversations"
            referencedColumns: ["lead_id"]
          },
          {
            foreignKeyName: "crm_leads_whatsapp_conversation_id_fkey"
            columns: ["whatsapp_conversation_id"]
            isOneToOne: false
            referencedRelation: "commercial_wa_messages"
            referencedColumns: ["lead_id"]
          },
          {
            foreignKeyName: "crm_leads_whatsapp_conversation_id_fkey"
            columns: ["whatsapp_conversation_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_oportunidades: {
        Row: {
          cliente_id: string
          created_at: string
          data_fechamento_esperada: string | null
          descricao: string | null
          id: string
          nome: string
          responsavel_id: string
          status: string
          updated_at: string
          valor_estimado: number | null
        }
        ComputedFields: never
        Insert: {
          cliente_id: string
          created_at?: string
          data_fechamento_esperada?: string | null
          descricao?: string | null
          id?: string
          nome: string
          responsavel_id: string
          status?: string
          updated_at?: string
          valor_estimado?: number | null
        }
        Update: {
          cliente_id?: string
          created_at?: string
          data_fechamento_esperada?: string | null
          descricao?: string | null
          id?: string
          nome?: string
          responsavel_id?: string
          status?: string
          updated_at?: string
          valor_estimado?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "crm_oportunidades_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "crm_clientes"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_pipeline_events: {
        Row: {
          actor_user_id: string | null
          created_at: string
          from_stage: string | null
          id: string
          is_manual: boolean
          lead_id: string
          payload: NonNullable<Json>
          tipo: string
          to_stage: string | null
        }
        ComputedFields: never
        Insert: {
          actor_user_id?: string | null
          created_at?: string
          from_stage?: string | null
          id?: string
          is_manual?: boolean
          lead_id: string
          payload?: NonNullable<Json>
          tipo: string
          to_stage?: string | null
        }
        Update: {
          actor_user_id?: string | null
          created_at?: string
          from_stage?: string | null
          id?: string
          is_manual?: boolean
          lead_id?: string
          payload?: NonNullable<Json>
          tipo?: string
          to_stage?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "crm_pipeline_events_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "crm_leads"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_pipeline_stages: {
        Row: {
          color: string
          created_at: string
          emoji: string | null
          id: string
          is_active: boolean
          name: string
          position: number
          slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          color?: string
          created_at?: string
          emoji?: string | null
          id?: string
          is_active?: boolean
          name: string
          position?: number
          slug: string
          updated_at?: string
        }
        Update: {
          color?: string
          created_at?: string
          emoji?: string | null
          id?: string
          is_active?: boolean
          name?: string
          position?: number
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      crm_potenciais_config: {
        Row: {
          atualizado_em: string
          grupo_id: string | null
          grupo_nome: string | null
          hora_envio: string
          id: number
          min_mensagens: number
          relatorio_ativo: boolean
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          grupo_id?: string | null
          grupo_nome?: string | null
          hora_envio?: string
          id?: number
          min_mensagens?: number
          relatorio_ativo?: boolean
        }
        Update: {
          atualizado_em?: string
          grupo_id?: string | null
          grupo_nome?: string | null
          hora_envio?: string
          id?: number
          min_mensagens?: number
          relatorio_ativo?: boolean
        }
        Relationships: []
      }
      crm_potenciais_envios: {
        Row: {
          chave: string
          criado_em: string
          criado_por: string | null
          data: string
          enviado_em: string | null
          erro: string | null
          grupo_id: string | null
          grupo_nome: string | null
          id: string
          mensagem: string | null
          status: string
          total: number
        }
        ComputedFields: never
        Insert: {
          chave: string
          criado_em?: string
          criado_por?: string | null
          data: string
          enviado_em?: string | null
          erro?: string | null
          grupo_id?: string | null
          grupo_nome?: string | null
          id?: string
          mensagem?: string | null
          status?: string
          total?: number
        }
        Update: {
          chave?: string
          criado_em?: string
          criado_por?: string | null
          data?: string
          enviado_em?: string | null
          erro?: string | null
          grupo_id?: string | null
          grupo_nome?: string | null
          id?: string
          mensagem?: string | null
          status?: string
          total?: number
        }
        Relationships: []
      }
      crm_remarketing_campanhas: {
        Row: {
          aprovado_em: string | null
          aprovado_por: string | null
          concluido_em: string | null
          criado_em: string
          criado_por: string | null
          hora_fim: string
          hora_inicio: string
          id: string
          incluir_saida: boolean
          intervalo_max_seg: number
          intervalo_min_seg: number
          limite_diario: number
          nome: string
          publico: NonNullable<Json>
          resposta_id: string | null
          status: string
          total: number
          ultimo_envio_em: string | null
        }
        ComputedFields: never
        Insert: {
          aprovado_em?: string | null
          aprovado_por?: string | null
          concluido_em?: string | null
          criado_em?: string
          criado_por?: string | null
          hora_fim?: string
          hora_inicio?: string
          id?: string
          incluir_saida?: boolean
          intervalo_max_seg?: number
          intervalo_min_seg?: number
          limite_diario?: number
          nome: string
          publico: NonNullable<Json>
          resposta_id?: string | null
          status?: string
          total?: number
          ultimo_envio_em?: string | null
        }
        Update: {
          aprovado_em?: string | null
          aprovado_por?: string | null
          concluido_em?: string | null
          criado_em?: string
          criado_por?: string | null
          hora_fim?: string
          hora_inicio?: string
          id?: string
          incluir_saida?: boolean
          intervalo_max_seg?: number
          intervalo_min_seg?: number
          limite_diario?: number
          nome?: string
          publico?: NonNullable<Json>
          resposta_id?: string | null
          status?: string
          total?: number
          ultimo_envio_em?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "crm_remarketing_campanhas_resposta_id_fkey"
            columns: ["resposta_id"]
            isOneToOne: false
            referencedRelation: "wa_respostas_rapidas"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_remarketing_destinatarios: {
        Row: {
          campanha_id: string
          conversation_id: string
          criado_em: string
          enviado_em: string | null
          id: string
          lead_id: string | null
          motivo: string | null
          nome: string | null
          respondeu_em: string | null
          status: string
          telefone: string | null
          travado_em: string | null
        }
        ComputedFields: never
        Insert: {
          campanha_id: string
          conversation_id: string
          criado_em?: string
          enviado_em?: string | null
          id?: string
          lead_id?: string | null
          motivo?: string | null
          nome?: string | null
          respondeu_em?: string | null
          status?: string
          telefone?: string | null
          travado_em?: string | null
        }
        Update: {
          campanha_id?: string
          conversation_id?: string
          criado_em?: string
          enviado_em?: string | null
          id?: string
          lead_id?: string | null
          motivo?: string | null
          nome?: string | null
          respondeu_em?: string | null
          status?: string
          telefone?: string | null
          travado_em?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "crm_remarketing_destinatarios_campanha_id_fkey"
            columns: ["campanha_id"]
            isOneToOne: false
            referencedRelation: "crm_remarketing_campanhas"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_remarketing_optout: {
        Row: {
          conversation_id: string | null
          criado_em: string
          motivo: string | null
          telefone_chave: string
        }
        ComputedFields: never
        Insert: {
          conversation_id?: string | null
          criado_em?: string
          motivo?: string | null
          telefone_chave: string
        }
        Update: {
          conversation_id?: string | null
          criado_em?: string
          motivo?: string | null
          telefone_chave?: string
        }
        Relationships: []
      }
      crm_report_config: {
        Row: {
          created_at: string
          enabled: boolean
          frequency: string
          group_id: string | null
          group_name: string | null
          id: string
          month_day: number
          send_time: string
          timezone: string
          updated_at: string
          weekday: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          enabled?: boolean
          frequency?: string
          group_id?: string | null
          group_name?: string | null
          id?: string
          month_day?: number
          send_time?: string
          timezone?: string
          updated_at?: string
          weekday?: number
        }
        Update: {
          created_at?: string
          enabled?: boolean
          frequency?: string
          group_id?: string | null
          group_name?: string | null
          id?: string
          month_day?: number
          send_time?: string
          timezone?: string
          updated_at?: string
          weekday?: number
        }
        Relationships: []
      }
      crm_report_log: {
        Row: {
          error_message: string | null
          frequency: string
          group_id: string | null
          group_name: string | null
          id: string
          leads_novos: number | null
          manual: boolean
          message: string | null
          nao_respondidos: number | null
          period_key: string
          respondidos: number | null
          sent_at: string
          status: string
        }
        ComputedFields: never
        Insert: {
          error_message?: string | null
          frequency: string
          group_id?: string | null
          group_name?: string | null
          id?: string
          leads_novos?: number | null
          manual?: boolean
          message?: string | null
          nao_respondidos?: number | null
          period_key: string
          respondidos?: number | null
          sent_at?: string
          status?: string
        }
        Update: {
          error_message?: string | null
          frequency?: string
          group_id?: string | null
          group_name?: string | null
          id?: string
          leads_novos?: number | null
          manual?: boolean
          message?: string | null
          nao_respondidos?: number | null
          period_key?: string
          respondidos?: number | null
          sent_at?: string
          status?: string
        }
        Relationships: []
      }
      custas_despesas: {
        Row: {
          cliente_id: string | null
          comprovante_nome: string | null
          comprovante_url: string | null
          created_at: string
          created_by: string
          data: string
          descricao: string
          id: string
          processo_id: string | null
          status: string
          tipo: string
          updated_at: string
          valor: number
        }
        ComputedFields: never
        Insert: {
          cliente_id?: string | null
          comprovante_nome?: string | null
          comprovante_url?: string | null
          created_at?: string
          created_by: string
          data?: string
          descricao: string
          id?: string
          processo_id?: string | null
          status?: string
          tipo?: string
          updated_at?: string
          valor?: number
        }
        Update: {
          cliente_id?: string | null
          comprovante_nome?: string | null
          comprovante_url?: string | null
          created_at?: string
          created_by?: string
          data?: string
          descricao?: string
          id?: string
          processo_id?: string | null
          status?: string
          tipo?: string
          updated_at?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "custas_despesas_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "crm_clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "custas_despesas_processo_id_fkey"
            columns: ["processo_id"]
            isOneToOne: false
            referencedRelation: "processos"
            referencedColumns: ["id"]
          },
        ]
      }
      decisao_anexos: {
        Row: {
          created_at: string
          decisao_id: string
          file_name: string
          file_size: number | null
          file_url: string
          id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          decisao_id: string
          file_name: string
          file_size?: number | null
          file_url: string
          id?: string
        }
        Update: {
          created_at?: string
          decisao_id?: string
          file_name?: string
          file_size?: number | null
          file_url?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "decisao_anexos_decisao_id_fkey"
            columns: ["decisao_id"]
            isOneToOne: false
            referencedRelation: "decisoes_favoraveis"
            referencedColumns: ["id"]
          },
        ]
      }
      decisao_compartilhamentos: {
        Row: {
          created_at: string
          decisao_id: string
          destinatario_id: string
          id: string
          mensagem: string | null
          remetente_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          decisao_id: string
          destinatario_id: string
          id?: string
          mensagem?: string | null
          remetente_id: string
        }
        Update: {
          created_at?: string
          decisao_id?: string
          destinatario_id?: string
          id?: string
          mensagem?: string | null
          remetente_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "decisao_compartilhamentos_decisao_id_fkey"
            columns: ["decisao_id"]
            isOneToOne: false
            referencedRelation: "decisoes_favoraveis"
            referencedColumns: ["id"]
          },
        ]
      }
      decisoes_favoraveis: {
        Row: {
          area_direito: string
          created_at: string
          created_by: string
          data_decisao: string
          ementa: string
          estrategias: string
          id: string
          instancia: string | null
          numero_processo: string
          tipo_acao: string
          titulo: string
          tribunal: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          area_direito: string
          created_at?: string
          created_by: string
          data_decisao: string
          ementa: string
          estrategias: string
          id?: string
          instancia?: string | null
          numero_processo: string
          tipo_acao: string
          titulo: string
          tribunal: string
          updated_at?: string
        }
        Update: {
          area_direito?: string
          created_at?: string
          created_by?: string
          data_decisao?: string
          ementa?: string
          estrategias?: string
          id?: string
          instancia?: string | null
          numero_processo?: string
          tipo_acao?: string
          titulo?: string
          tribunal?: string
          updated_at?: string
        }
        Relationships: []
      }
      declaracoes_justica_gratuita: {
        Row: {
          cliente_cpf: string | null
          cliente_endereco: string | null
          cliente_id: string | null
          cliente_nome: string
          created_at: string
          created_by: string
          id: string
          informacoes_adicionais: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cliente_cpf?: string | null
          cliente_endereco?: string | null
          cliente_id?: string | null
          cliente_nome: string
          created_at?: string
          created_by: string
          id?: string
          informacoes_adicionais?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          cliente_cpf?: string | null
          cliente_endereco?: string | null
          cliente_id?: string | null
          cliente_nome?: string
          created_at?: string
          created_by?: string
          id?: string
          informacoes_adicionais?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "declaracoes_justica_gratuita_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "crm_clientes"
            referencedColumns: ["id"]
          },
        ]
      }
      dje_advogados_monitorados: {
        Row: {
          ativo: boolean
          created_at: string
          created_by: string | null
          id: string
          nome: string
          oab: string | null
          tribunais: string[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          created_at?: string
          created_by?: string | null
          id?: string
          nome: string
          oab?: string | null
          tribunais?: string[]
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          created_at?: string
          created_by?: string | null
          id?: string
          nome?: string
          oab?: string | null
          tribunais?: string[]
          updated_at?: string
        }
        Relationships: []
      }
      dje_sync_historico: {
        Row: {
          detalhes: Json | null
          duracao_ms: number | null
          erro_mensagem: string | null
          executado_em: string
          id: string
          origem: string
          status: string
          total_erros: number
          total_inserts: number
          total_novas: number
          tribunais_resumo: NonNullable<Json>
          trigger_type: string
        }
        ComputedFields: never
        Insert: {
          detalhes?: Json | null
          duracao_ms?: number | null
          erro_mensagem?: string | null
          executado_em?: string
          id?: string
          origem: string
          status: string
          total_erros?: number
          total_inserts?: number
          total_novas?: number
          tribunais_resumo?: NonNullable<Json>
          trigger_type?: string
        }
        Update: {
          detalhes?: Json | null
          duracao_ms?: number | null
          erro_mensagem?: string | null
          executado_em?: string
          id?: string
          origem?: string
          status?: string
          total_erros?: number
          total_inserts?: number
          total_novas?: number
          tribunais_resumo?: NonNullable<Json>
          trigger_type?: string
        }
        Relationships: []
      }
      djen_monitoramentos: {
        Row: {
          apelido: string | null
          ativo: boolean
          created_at: string
          created_by: string | null
          id: string
          nome_advogado: string | null
          numero_oab: string | null
          numero_processo: string | null
          tipo: string
          uf_oab: string | null
          ultima_sincronizacao: string | null
        }
        ComputedFields: never
        Insert: {
          apelido?: string | null
          ativo?: boolean
          created_at?: string
          created_by?: string | null
          id?: string
          nome_advogado?: string | null
          numero_oab?: string | null
          numero_processo?: string | null
          tipo: string
          uf_oab?: string | null
          ultima_sincronizacao?: string | null
        }
        Update: {
          apelido?: string | null
          ativo?: boolean
          created_at?: string
          created_by?: string | null
          id?: string
          nome_advogado?: string | null
          numero_oab?: string | null
          numero_processo?: string | null
          tipo?: string
          uf_oab?: string | null
          ultima_sincronizacao?: string | null
        }
        Relationships: []
      }
      djen_publicacoes: {
        Row: {
          advogados: Json | null
          area_direito: string | null
          created_at: string
          data_disponibilizacao: string
          destinatarios: Json | null
          hash: string | null
          id: string
          id_djen: string
          link: string | null
          monitoramento_id: string | null
          nome_classe: string | null
          nome_orgao: string | null
          numero_processo: string | null
          numero_processo_mascara: string | null
          observacao: string | null
          prazo_id: string | null
          processo_id: string | null
          responsavel_id: string | null
          sigla_tribunal: string | null
          status: string
          texto_html: string | null
          texto_limpo: string | null
          tipo_comunicacao: string | null
          tipo_documento: string | null
        }
        ComputedFields: never
        Insert: {
          advogados?: Json | null
          area_direito?: string | null
          created_at?: string
          data_disponibilizacao: string
          destinatarios?: Json | null
          hash?: string | null
          id?: string
          id_djen: string
          link?: string | null
          monitoramento_id?: string | null
          nome_classe?: string | null
          nome_orgao?: string | null
          numero_processo?: string | null
          numero_processo_mascara?: string | null
          observacao?: string | null
          prazo_id?: string | null
          processo_id?: string | null
          responsavel_id?: string | null
          sigla_tribunal?: string | null
          status?: string
          texto_html?: string | null
          texto_limpo?: string | null
          tipo_comunicacao?: string | null
          tipo_documento?: string | null
        }
        Update: {
          advogados?: Json | null
          area_direito?: string | null
          created_at?: string
          data_disponibilizacao?: string
          destinatarios?: Json | null
          hash?: string | null
          id?: string
          id_djen?: string
          link?: string | null
          monitoramento_id?: string | null
          nome_classe?: string | null
          nome_orgao?: string | null
          numero_processo?: string | null
          numero_processo_mascara?: string | null
          observacao?: string | null
          prazo_id?: string | null
          processo_id?: string | null
          responsavel_id?: string | null
          sigla_tribunal?: string | null
          status?: string
          texto_html?: string | null
          texto_limpo?: string | null
          tipo_comunicacao?: string | null
          tipo_documento?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "djen_publicacoes_monitoramento_id_fkey"
            columns: ["monitoramento_id"]
            isOneToOne: false
            referencedRelation: "djen_monitoramentos"
            referencedColumns: ["id"]
          },
        ]
      }
      djen_sync_logs: {
        Row: {
          duracao_ms: number | null
          erros: Json | null
          executado_em: string
          id: string
          monitoramentos_processados: number | null
          origem: string
          total_encontradas: number | null
          total_novas: number | null
        }
        ComputedFields: never
        Insert: {
          duracao_ms?: number | null
          erros?: Json | null
          executado_em?: string
          id?: string
          monitoramentos_processados?: number | null
          origem: string
          total_encontradas?: number | null
          total_novas?: number | null
        }
        Update: {
          duracao_ms?: number | null
          erros?: Json | null
          executado_em?: string
          id?: string
          monitoramentos_processados?: number | null
          origem?: string
          total_encontradas?: number | null
          total_novas?: number | null
        }
        Relationships: []
      }
      doc_areas: {
        Row: {
          created_at: string
          id: string
          nome: string
          ordem: number
          slug: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          nome: string
          ordem?: number
          slug: string
        }
        Update: {
          created_at?: string
          id?: string
          nome?: string
          ordem?: number
          slug?: string
        }
        Relationships: []
      }
      doc_arquivos: {
        Row: {
          conteudo: string | null
          created_at: string
          created_by: string
          file_name: string | null
          file_size: number | null
          file_type: string | null
          file_url: string | null
          id: string
          nome: string
          pasta_id: string | null
          tags: string[] | null
          tipo: string
          updated_at: string
          versao: number
        }
        ComputedFields: never
        Insert: {
          conteudo?: string | null
          created_at?: string
          created_by: string
          file_name?: string | null
          file_size?: number | null
          file_type?: string | null
          file_url?: string | null
          id?: string
          nome: string
          pasta_id?: string | null
          tags?: string[] | null
          tipo?: string
          updated_at?: string
          versao?: number
        }
        Update: {
          conteudo?: string | null
          created_at?: string
          created_by?: string
          file_name?: string | null
          file_size?: number | null
          file_type?: string | null
          file_url?: string | null
          id?: string
          nome?: string
          pasta_id?: string | null
          tags?: string[] | null
          tipo?: string
          updated_at?: string
          versao?: number
        }
        Relationships: [
          {
            foreignKeyName: "doc_arquivos_pasta_id_fkey"
            columns: ["pasta_id"]
            isOneToOne: false
            referencedRelation: "doc_pastas"
            referencedColumns: ["id"]
          },
        ]
      }
      doc_cliente_complemento: {
        Row: {
          advbox_client_id: number
          atualizado_por: string | null
          created_at: string
          estado_civil: string | null
          nacionalidade: string | null
          nome_mae: string | null
          profissao: string | null
          representante_cep: string | null
          representante_cidade: string | null
          representante_cpf_cnpj: string | null
          representante_data_nascimento: string | null
          representante_endereco: string | null
          representante_nome: string | null
          representante_pais: string | null
          representante_rg: string | null
          representante_uf: string | null
          rg: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          advbox_client_id: number
          atualizado_por?: string | null
          created_at?: string
          estado_civil?: string | null
          nacionalidade?: string | null
          nome_mae?: string | null
          profissao?: string | null
          representante_cep?: string | null
          representante_cidade?: string | null
          representante_cpf_cnpj?: string | null
          representante_data_nascimento?: string | null
          representante_endereco?: string | null
          representante_nome?: string | null
          representante_pais?: string | null
          representante_rg?: string | null
          representante_uf?: string | null
          rg?: string | null
          updated_at?: string
        }
        Update: {
          advbox_client_id?: number
          atualizado_por?: string | null
          created_at?: string
          estado_civil?: string | null
          nacionalidade?: string | null
          nome_mae?: string | null
          profissao?: string | null
          representante_cep?: string | null
          representante_cidade?: string | null
          representante_cpf_cnpj?: string | null
          representante_data_nascimento?: string | null
          representante_endereco?: string | null
          representante_nome?: string | null
          representante_pais?: string | null
          representante_rg?: string | null
          representante_uf?: string | null
          rg?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      doc_config_global: {
        Row: {
          alinhamento_padrao: string
          cabecalho_html: string | null
          created_at: string
          entrelinha_padrao: number
          espaco_antes_pt: number
          espaco_depois_pt: number
          fonte_padrao: string
          formatacao_v2: boolean
          id: string
          logo_url: string | null
          margens: NonNullable<Json>
          numerar_paginas: boolean
          recuo_primeira_linha_cm: number
          rodape_html: string | null
          tamanho_fonte: string
          timbre_url: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          alinhamento_padrao?: string
          cabecalho_html?: string | null
          created_at?: string
          entrelinha_padrao?: number
          espaco_antes_pt?: number
          espaco_depois_pt?: number
          fonte_padrao?: string
          formatacao_v2?: boolean
          id?: string
          logo_url?: string | null
          margens?: NonNullable<Json>
          numerar_paginas?: boolean
          recuo_primeira_linha_cm?: number
          rodape_html?: string | null
          tamanho_fonte?: string
          timbre_url?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          alinhamento_padrao?: string
          cabecalho_html?: string | null
          created_at?: string
          entrelinha_padrao?: number
          espaco_antes_pt?: number
          espaco_depois_pt?: number
          fonte_padrao?: string
          formatacao_v2?: boolean
          id?: string
          logo_url?: string | null
          margens?: NonNullable<Json>
          numerar_paginas?: boolean
          recuo_primeira_linha_cm?: number
          rodape_html?: string | null
          tamanho_fonte?: string
          timbre_url?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      doc_documentos: {
        Row: {
          cliente_id: string | null
          cliente_nome: string | null
          conteudo_final: string
          created_at: string
          created_by: string | null
          deleted_at: string | null
          id: string
          nome: string
          processo_id: string | null
          processo_numero: string | null
          status: string
          template_id: string | null
          template_nome: string | null
          updated_at: string
          valores_manuais: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          cliente_id?: string | null
          cliente_nome?: string | null
          conteudo_final?: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          id?: string
          nome: string
          processo_id?: string | null
          processo_numero?: string | null
          status?: string
          template_id?: string | null
          template_nome?: string | null
          updated_at?: string
          valores_manuais?: NonNullable<Json>
        }
        Update: {
          cliente_id?: string | null
          cliente_nome?: string | null
          conteudo_final?: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          id?: string
          nome?: string
          processo_id?: string | null
          processo_numero?: string | null
          status?: string
          template_id?: string | null
          template_nome?: string | null
          updated_at?: string
          valores_manuais?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "doc_documentos_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "doc_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      doc_pastas: {
        Row: {
          created_at: string
          created_by: string
          id: string
          nome: string
          parent_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          id?: string
          nome: string
          parent_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          nome?: string
          parent_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "doc_pastas_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "doc_pastas"
            referencedColumns: ["id"]
          },
        ]
      }
      doc_processo_complemento: {
        Row: {
          advbox_lawsuit_id: number
          atualizado_por: string | null
          comarca: string | null
          created_at: string
          data_arquivamento: string | null
          data_transito: string | null
          fatos_fundamentos: string | null
          honorarios: string | null
          processo_originario: string | null
          segmento_judiciario: string | null
          tribunal: string | null
          updated_at: string
          vara: string | null
        }
        ComputedFields: never
        Insert: {
          advbox_lawsuit_id: number
          atualizado_por?: string | null
          comarca?: string | null
          created_at?: string
          data_arquivamento?: string | null
          data_transito?: string | null
          fatos_fundamentos?: string | null
          honorarios?: string | null
          processo_originario?: string | null
          segmento_judiciario?: string | null
          tribunal?: string | null
          updated_at?: string
          vara?: string | null
        }
        Update: {
          advbox_lawsuit_id?: number
          atualizado_por?: string | null
          comarca?: string | null
          created_at?: string
          data_arquivamento?: string | null
          data_transito?: string | null
          fatos_fundamentos?: string | null
          honorarios?: string | null
          processo_originario?: string | null
          segmento_judiciario?: string | null
          tribunal?: string | null
          updated_at?: string
          vara?: string | null
        }
        Relationships: []
      }
      doc_template_favoritos: {
        Row: {
          created_at: string
          template_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          template_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          template_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "doc_template_favoritos_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "doc_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      doc_template_versoes: {
        Row: {
          autor_id: string | null
          conteudo: string | null
          created_at: string
          id: string
          margens: Json | null
          nome: string | null
          template_id: string
          versao: number
        }
        ComputedFields: never
        Insert: {
          autor_id?: string | null
          conteudo?: string | null
          created_at?: string
          id?: string
          margens?: Json | null
          nome?: string | null
          template_id: string
          versao: number
        }
        Update: {
          autor_id?: string | null
          conteudo?: string | null
          created_at?: string
          id?: string
          margens?: Json | null
          nome?: string | null
          template_id?: string
          versao?: number
        }
        Relationships: [
          {
            foreignKeyName: "doc_template_versoes_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "doc_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      doc_templates: {
        Row: {
          area_id: string | null
          arquivo_original_nome: string | null
          arquivo_original_url: string | null
          cabecalho_html: string | null
          conteudo: string
          created_at: string
          created_by: string | null
          deleted_at: string | null
          fonte_padrao: string | null
          id: string
          marca_dagua: string | null
          margens: NonNullable<Json>
          nome: string
          numerar_paginas: boolean
          orientacao: string
          origem: string
          papel_timbrado: boolean
          publico: boolean
          rodape_html: string | null
          slug: string
          tamanho_fonte: string | null
          tipo_id: string | null
          updated_at: string
          updated_by: string | null
          usar_config_global: boolean
          variaveis_detectadas: Json | null
          versao: number
        }
        ComputedFields: never
        Insert: {
          area_id?: string | null
          arquivo_original_nome?: string | null
          arquivo_original_url?: string | null
          cabecalho_html?: string | null
          conteudo?: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          fonte_padrao?: string | null
          id?: string
          marca_dagua?: string | null
          margens?: NonNullable<Json>
          nome?: string
          numerar_paginas?: boolean
          orientacao?: string
          origem?: string
          papel_timbrado?: boolean
          publico?: boolean
          rodape_html?: string | null
          slug: string
          tamanho_fonte?: string | null
          tipo_id?: string | null
          updated_at?: string
          updated_by?: string | null
          usar_config_global?: boolean
          variaveis_detectadas?: Json | null
          versao?: number
        }
        Update: {
          area_id?: string | null
          arquivo_original_nome?: string | null
          arquivo_original_url?: string | null
          cabecalho_html?: string | null
          conteudo?: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          fonte_padrao?: string | null
          id?: string
          marca_dagua?: string | null
          margens?: NonNullable<Json>
          nome?: string
          numerar_paginas?: boolean
          orientacao?: string
          origem?: string
          papel_timbrado?: boolean
          publico?: boolean
          rodape_html?: string | null
          slug?: string
          tamanho_fonte?: string | null
          tipo_id?: string | null
          updated_at?: string
          updated_by?: string | null
          usar_config_global?: boolean
          variaveis_detectadas?: Json | null
          versao?: number
        }
        Relationships: [
          {
            foreignKeyName: "doc_templates_area_id_fkey"
            columns: ["area_id"]
            isOneToOne: false
            referencedRelation: "doc_areas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "doc_templates_tipo_id_fkey"
            columns: ["tipo_id"]
            isOneToOne: false
            referencedRelation: "doc_tipos"
            referencedColumns: ["id"]
          },
        ]
      }
      doc_tipos: {
        Row: {
          created_at: string
          id: string
          nome: string
          ordem: number
          slug: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          nome: string
          ordem?: number
          slug: string
        }
        Update: {
          created_at?: string
          id?: string
          nome?: string
          ordem?: number
          slug?: string
        }
        Relationships: []
      }
      doc_variaveis: {
        Row: {
          automatica: boolean
          caixa: string
          chave: string
          created_at: string
          fallback: string | null
          formato: string
          grupo: string
          id: string
          negrito: boolean
          obrigatoria: boolean
          ordem: number
          origem_coluna: string | null
          origem_expressao: string | null
          origem_tabela: string | null
          papel: string | null
          prefixo: string | null
          rotulo: string
          rotulo_norm: string
          sufixo: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          automatica?: boolean
          caixa?: string
          chave: string
          created_at?: string
          fallback?: string | null
          formato?: string
          grupo: string
          id?: string
          negrito?: boolean
          obrigatoria?: boolean
          ordem?: number
          origem_coluna?: string | null
          origem_expressao?: string | null
          origem_tabela?: string | null
          papel?: string | null
          prefixo?: string | null
          rotulo: string
          rotulo_norm: string
          sufixo?: string | null
          updated_at?: string
        }
        Update: {
          automatica?: boolean
          caixa?: string
          chave?: string
          created_at?: string
          fallback?: string | null
          formato?: string
          grupo?: string
          id?: string
          negrito?: boolean
          obrigatoria?: boolean
          ordem?: number
          origem_coluna?: string | null
          origem_expressao?: string | null
          origem_tabela?: string | null
          papel?: string | null
          prefixo?: string | null
          rotulo?: string
          rotulo_norm?: string
          sufixo?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      doc_variavel_aliases: {
        Row: {
          created_at: string
          id: string
          rotulo: string
          rotulo_norm: string
          variavel_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          rotulo: string
          rotulo_norm: string
          variavel_id: string
        }
        Update: {
          created_at?: string
          id?: string
          rotulo?: string
          rotulo_norm?: string
          variavel_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "doc_variavel_aliases_variavel_id_fkey"
            columns: ["variavel_id"]
            isOneToOne: false
            referencedRelation: "doc_variaveis"
            referencedColumns: ["id"]
          },
        ]
      }
      doc_versoes: {
        Row: {
          arquivo_id: string
          conteudo: string | null
          created_at: string
          created_by: string
          file_url: string | null
          id: string
          observacoes: string | null
          versao: number
        }
        ComputedFields: never
        Insert: {
          arquivo_id: string
          conteudo?: string | null
          created_at?: string
          created_by: string
          file_url?: string | null
          id?: string
          observacoes?: string | null
          versao: number
        }
        Update: {
          arquivo_id?: string
          conteudo?: string | null
          created_at?: string
          created_by?: string
          file_url?: string | null
          id?: string
          observacoes?: string | null
          versao?: number
        }
        Relationships: [
          {
            foreignKeyName: "doc_versoes_arquivo_id_fkey"
            columns: ["arquivo_id"]
            isOneToOne: false
            referencedRelation: "doc_arquivos"
            referencedColumns: ["id"]
          },
        ]
      }
      docai_chunks: {
        Row: {
          chunk_index: number
          client_id: number
          content: string
          created_at: string
          document_type: string | null
          drive_file_id: string
          embedding: string | null
          file_id: string
          file_name: string | null
          file_path: string | null
          file_type: string | null
          id: string
          page_number: number | null
          sheet_name: string | null
          tsv: unknown
          web_view_link: string | null
        }
        ComputedFields: never
        Insert: {
          chunk_index: number
          client_id: number
          content: string
          created_at?: string
          document_type?: string | null
          drive_file_id: string
          embedding?: string | null
          file_id: string
          file_name?: string | null
          file_path?: string | null
          file_type?: string | null
          id?: string
          page_number?: number | null
          sheet_name?: string | null
          tsv?: never
          web_view_link?: string | null
        }
        Update: {
          chunk_index?: number
          client_id?: number
          content?: string
          created_at?: string
          document_type?: string | null
          drive_file_id?: string
          embedding?: string | null
          file_id?: string
          file_name?: string | null
          file_path?: string | null
          file_type?: string | null
          id?: string
          page_number?: number | null
          sheet_name?: string | null
          tsv?: never
          web_view_link?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "docai_chunks_file_id_fkey"
            columns: ["file_id"]
            isOneToOne: false
            referencedRelation: "docai_files"
            referencedColumns: ["id"]
          },
        ]
      }
      docai_client_folders: {
        Row: {
          client_cpf: string | null
          client_id: number
          client_name: string
          created_at: string
          files_error: number
          files_indexed: number
          files_total: number
          folder_id: string
          folder_name: string | null
          last_walk_at: string | null
          matched_by: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_cpf?: string | null
          client_id: number
          client_name: string
          created_at?: string
          files_error?: number
          files_indexed?: number
          files_total?: number
          folder_id: string
          folder_name?: string | null
          last_walk_at?: string | null
          matched_by?: string | null
          updated_at?: string
        }
        Update: {
          client_cpf?: string | null
          client_id?: number
          client_name?: string
          created_at?: string
          files_error?: number
          files_indexed?: number
          files_total?: number
          folder_id?: string
          folder_name?: string | null
          last_walk_at?: string | null
          matched_by?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      docai_engine_state: {
        Row: {
          embeddings_enabled: boolean
          files_processed_total: number
          id: boolean
          last_error: string | null
          last_run_at: string | null
          locked_until: string | null
          paused_at: string | null
          paused_reason: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          embeddings_enabled?: boolean
          files_processed_total?: number
          id?: boolean
          last_error?: string | null
          last_run_at?: string | null
          locked_until?: string | null
          paused_at?: string | null
          paused_reason?: string | null
          status?: string
        }
        Update: {
          embeddings_enabled?: boolean
          files_processed_total?: number
          id?: boolean
          last_error?: string | null
          last_run_at?: string | null
          locked_until?: string | null
          paused_at?: string | null
          paused_reason?: string | null
          status?: string
        }
        Relationships: []
      }
      docai_files: {
        Row: {
          chars: number
          checksum: string | null
          chunks_count: number
          client_folder_id: string
          client_id: number
          created_at: string
          doc_date: string | null
          document_type: string | null
          drive_file_id: string
          drive_modified_time: string | null
          error: string | null
          file_name: string
          file_path: string | null
          file_type: string | null
          id: string
          indexed_at: string | null
          metadata: NonNullable<Json>
          mime_type: string | null
          ocr_used: boolean
          pages: number | null
          parent_folder_id: string | null
          size_bytes: number | null
          status: string
          updated_at: string
          web_view_link: string | null
        }
        ComputedFields: never
        Insert: {
          chars?: number
          checksum?: string | null
          chunks_count?: number
          client_folder_id: string
          client_id: number
          created_at?: string
          doc_date?: string | null
          document_type?: string | null
          drive_file_id: string
          drive_modified_time?: string | null
          error?: string | null
          file_name: string
          file_path?: string | null
          file_type?: string | null
          id?: string
          indexed_at?: string | null
          metadata?: NonNullable<Json>
          mime_type?: string | null
          ocr_used?: boolean
          pages?: number | null
          parent_folder_id?: string | null
          size_bytes?: number | null
          status?: string
          updated_at?: string
          web_view_link?: string | null
        }
        Update: {
          chars?: number
          checksum?: string | null
          chunks_count?: number
          client_folder_id?: string
          client_id?: number
          created_at?: string
          doc_date?: string | null
          document_type?: string | null
          drive_file_id?: string
          drive_modified_time?: string | null
          error?: string | null
          file_name?: string
          file_path?: string | null
          file_type?: string | null
          id?: string
          indexed_at?: string | null
          metadata?: NonNullable<Json>
          mime_type?: string | null
          ocr_used?: boolean
          pages?: number | null
          parent_folder_id?: string | null
          size_bytes?: number | null
          status?: string
          updated_at?: string
          web_view_link?: string | null
        }
        Relationships: []
      }
      docai_internal_config: {
        Row: {
          key: string
          updated_at: string
          value: string
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          value: string
        }
        Update: {
          key?: string
          updated_at?: string
          value?: string
        }
        Relationships: []
      }
      docai_query_log: {
        Row: {
          agent_id: string | null
          chunks_used: number
          client_id: number | null
          created_at: string
          files_accessed: NonNullable<Json>
          id: string
          query: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          agent_id?: string | null
          chunks_used?: number
          client_id?: number | null
          created_at?: string
          files_accessed?: NonNullable<Json>
          id?: string
          query?: string | null
          user_id?: string | null
        }
        Update: {
          agent_id?: string | null
          chunks_used?: number
          client_id?: number | null
          created_at?: string
          files_accessed?: NonNullable<Json>
          id?: string
          query?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      docai_queue: {
        Row: {
          attempts: number
          client_id: number
          client_name: string | null
          created_at: string
          files_done: number
          finished_at: string | null
          last_error: string | null
          priority: number
          requested_by: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          client_id: number
          client_name?: string | null
          created_at?: string
          files_done?: number
          finished_at?: string | null
          last_error?: string | null
          priority?: number
          requested_by?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          attempts?: number
          client_id?: number
          client_name?: string | null
          created_at?: string
          files_done?: number
          finished_at?: string | null
          last_error?: string | null
          priority?: number
          requested_by?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      documentos_marcados: {
        Row: {
          codigo_verificacao: string
          cpf_cliente: string | null
          cpf_mascarado: string | null
          created_at: string
          created_by: string | null
          data_marcacao: string
          hash_marcado: string | null
          hash_original: string
          id: string
          iniciais_cliente: string
          intensidade: string
          nome_arquivo: string
          nome_cliente: string
          numero_processo: string | null
          observacao: string | null
        }
        ComputedFields: never
        Insert: {
          codigo_verificacao: string
          cpf_cliente?: string | null
          cpf_mascarado?: string | null
          created_at?: string
          created_by?: string | null
          data_marcacao?: string
          hash_marcado?: string | null
          hash_original: string
          id?: string
          iniciais_cliente: string
          intensidade?: string
          nome_arquivo: string
          nome_cliente: string
          numero_processo?: string | null
          observacao?: string | null
        }
        Update: {
          codigo_verificacao?: string
          cpf_cliente?: string | null
          cpf_mascarado?: string | null
          created_at?: string
          created_by?: string | null
          data_marcacao?: string
          hash_marcado?: string | null
          hash_original?: string
          id?: string
          iniciais_cliente?: string
          intensidade?: string
          nome_arquivo?: string
          nome_cliente?: string
          numero_processo?: string | null
          observacao?: string | null
        }
        Relationships: []
      }
      drive_category_folders: {
        Row: {
          category: string
          client_folder_id: string
          created_at: string
          drive_folder_id: string
          folder_name: string
          id: string
          managed_by_ai: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category: string
          client_folder_id: string
          created_at?: string
          drive_folder_id: string
          folder_name: string
          id?: string
          managed_by_ai?: boolean
          updated_at?: string
        }
        Update: {
          category?: string
          client_folder_id?: string
          created_at?: string
          drive_folder_id?: string
          folder_name?: string
          id?: string
          managed_by_ai?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      drive_classification_log: {
        Row: {
          action: string
          category: string | null
          confidence: number | null
          created_at: string
          destination_folder_id: string | null
          destination_folder_name: string | null
          document_type: string | null
          error: string | null
          file_id: string
          file_name: string | null
          id: string
          mime_type: string | null
          moved: boolean
          performed_by: string
          reason: string | null
          source_folder_id: string | null
          source_folder_name: string | null
          status: string
          undone: boolean
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action?: string
          category?: string | null
          confidence?: number | null
          created_at?: string
          destination_folder_id?: string | null
          destination_folder_name?: string | null
          document_type?: string | null
          error?: string | null
          file_id: string
          file_name?: string | null
          id?: string
          mime_type?: string | null
          moved?: boolean
          performed_by?: string
          reason?: string | null
          source_folder_id?: string | null
          source_folder_name?: string | null
          status?: string
          undone?: boolean
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          action?: string
          category?: string | null
          confidence?: number | null
          created_at?: string
          destination_folder_id?: string | null
          destination_folder_name?: string | null
          document_type?: string | null
          error?: string | null
          file_id?: string
          file_name?: string | null
          id?: string
          mime_type?: string | null
          moved?: boolean
          performed_by?: string
          reason?: string | null
          source_folder_id?: string | null
          source_folder_name?: string | null
          status?: string
          undone?: boolean
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      drive_folder_audit: {
        Row: {
          client_id: number | null
          created_at: string
          created_by: string | null
          folder_id: string
          folder_name: string
          id: string
          kind: string
          parent_folder_id: string | null
          source: string
        }
        ComputedFields: never
        Insert: {
          client_id?: number | null
          created_at?: string
          created_by?: string | null
          folder_id: string
          folder_name: string
          id?: string
          kind: string
          parent_folder_id?: string | null
          source: string
        }
        Update: {
          client_id?: number | null
          created_at?: string
          created_by?: string | null
          folder_id?: string
          folder_name?: string
          id?: string
          kind?: string
          parent_folder_id?: string | null
          source?: string
        }
        Relationships: []
      }
      drive_meet_recordings: {
        Row: {
          created_time: string | null
          duration_millis: number | null
          file_id: string
          folder_id: string | null
          mime_type: string | null
          modified_time: string | null
          name: string
          removed: boolean
          size: number | null
          synced_at: string
          web_view_link: string | null
        }
        ComputedFields: never
        Insert: {
          created_time?: string | null
          duration_millis?: number | null
          file_id: string
          folder_id?: string | null
          mime_type?: string | null
          modified_time?: string | null
          name: string
          removed?: boolean
          size?: number | null
          synced_at?: string
          web_view_link?: string | null
        }
        Update: {
          created_time?: string | null
          duration_millis?: number | null
          file_id?: string
          folder_id?: string | null
          mime_type?: string | null
          modified_time?: string | null
          name?: string
          removed?: boolean
          size?: number | null
          synced_at?: string
          web_view_link?: string | null
        }
        Relationships: []
      }
      drive_office_settings: {
        Row: {
          created_at: string
          id: boolean
          official_drive_folder_id: string | null
          official_drive_folder_name: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: boolean
          official_drive_folder_id?: string | null
          official_drive_folder_name?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          id?: boolean
          official_drive_folder_id?: string | null
          official_drive_folder_name?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      email_campanhas: {
        Row: {
          assunto: string
          conteudo_html: string | null
          created_at: string
          created_by: string
          data_agendamento: string | null
          id: string
          metricas: Json | null
          nome: string
          segmento_id: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assunto: string
          conteudo_html?: string | null
          created_at?: string
          created_by: string
          data_agendamento?: string | null
          id?: string
          metricas?: Json | null
          nome: string
          segmento_id?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          assunto?: string
          conteudo_html?: string | null
          created_at?: string
          created_by?: string
          data_agendamento?: string | null
          id?: string
          metricas?: Json | null
          nome?: string
          segmento_id?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_campanhas_segmento_id_fkey"
            columns: ["segmento_id"]
            isOneToOne: false
            referencedRelation: "email_segmentos"
            referencedColumns: ["id"]
          },
        ]
      }
      email_segmentos: {
        Row: {
          created_at: string
          created_by: string
          criterios: Json | null
          id: string
          nome: string
          total_contatos: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          criterios?: Json | null
          id?: string
          nome: string
          total_contatos?: number | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          criterios?: Json | null
          id?: string
          nome?: string
          total_contatos?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      escritorio_config: {
        Row: {
          celular: string | null
          cidade: string | null
          cnpj: string | null
          created_at: string
          descricao: string | null
          email: string | null
          endereco: string | null
          id: string
          logo_url: string | null
          missao: string | null
          nome: string
          nome_fantasia: string | null
          razao_social: string | null
          site: string | null
          telefone: string | null
          uf: string | null
          updated_at: string
          valores: string | null
          visao: string | null
        }
        ComputedFields: never
        Insert: {
          celular?: string | null
          cidade?: string | null
          cnpj?: string | null
          created_at?: string
          descricao?: string | null
          email?: string | null
          endereco?: string | null
          id?: string
          logo_url?: string | null
          missao?: string | null
          nome?: string
          nome_fantasia?: string | null
          razao_social?: string | null
          site?: string | null
          telefone?: string | null
          uf?: string | null
          updated_at?: string
          valores?: string | null
          visao?: string | null
        }
        Update: {
          celular?: string | null
          cidade?: string | null
          cnpj?: string | null
          created_at?: string
          descricao?: string | null
          email?: string | null
          endereco?: string | null
          id?: string
          logo_url?: string | null
          missao?: string | null
          nome?: string
          nome_fantasia?: string | null
          razao_social?: string | null
          site?: string | null
          telefone?: string | null
          uf?: string | null
          updated_at?: string
          valores?: string | null
          visao?: string | null
        }
        Relationships: []
      }
      escritorio_historia: {
        Row: {
          conteudo_md: string
          created_at: string
          fundacao_ano: number | null
          id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          conteudo_md?: string
          created_at?: string
          fundacao_ano?: number | null
          id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          conteudo_md?: string
          created_at?: string
          fundacao_ano?: number | null
          id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      escritorio_identidade_visual: {
        Row: {
          ativo: boolean
          cabecalho_html: string
          cidade_uf: string | null
          created_at: string
          email: string | null
          endereco: string | null
          id: string
          logo_url: string | null
          nome_escritorio: string
          oab_responsavel: string | null
          rodape_html: string
          telefone: string | null
          timbre_docx_path: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          cabecalho_html?: string
          cidade_uf?: string | null
          created_at?: string
          email?: string | null
          endereco?: string | null
          id?: string
          logo_url?: string | null
          nome_escritorio?: string
          oab_responsavel?: string | null
          rodape_html?: string
          telefone?: string | null
          timbre_docx_path?: string | null
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          cabecalho_html?: string
          cidade_uf?: string | null
          created_at?: string
          email?: string | null
          endereco?: string | null
          id?: string
          logo_url?: string | null
          nome_escritorio?: string
          oab_responsavel?: string | null
          rodape_html?: string
          telefone?: string | null
          timbre_docx_path?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      escritorio_premios: {
        Row: {
          ano: number | null
          created_at: string
          descricao: string | null
          foto_url: string | null
          id: string
          ordem: number
          titulo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ano?: number | null
          created_at?: string
          descricao?: string | null
          foto_url?: string | null
          id?: string
          ordem?: number
          titulo: string
          updated_at?: string
        }
        Update: {
          ano?: number | null
          created_at?: string
          descricao?: string | null
          foto_url?: string | null
          id?: string
          ordem?: number
          titulo?: string
          updated_at?: string
        }
        Relationships: []
      }
      evento_midias: {
        Row: {
          created_at: string
          evento_id: string
          file_name: string
          file_size: number | null
          file_type: string | null
          file_url: string
          id: string
          uploaded_by: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          evento_id: string
          file_name: string
          file_size?: number | null
          file_type?: string | null
          file_url: string
          id?: string
          uploaded_by: string
        }
        Update: {
          created_at?: string
          evento_id?: string
          file_name?: string
          file_size?: number | null
          file_type?: string | null
          file_url?: string
          id?: string
          uploaded_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "evento_midias_evento_id_fkey"
            columns: ["evento_id"]
            isOneToOne: false
            referencedRelation: "eventos_galeria"
            referencedColumns: ["id"]
          },
        ]
      }
      eventos_galeria: {
        Row: {
          capa_url: string | null
          created_at: string
          created_by: string
          data_evento: string
          descricao: string | null
          id: string
          titulo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          capa_url?: string | null
          created_at?: string
          created_by: string
          data_evento?: string
          descricao?: string | null
          id?: string
          titulo: string
          updated_at?: string
        }
        Update: {
          capa_url?: string | null
          created_at?: string
          created_by?: string
          data_evento?: string
          descricao?: string | null
          id?: string
          titulo?: string
          updated_at?: string
        }
        Relationships: []
      }
      explicacoes_cache: {
        Row: {
          criada_em: string
          explicacao: string
          id: string
          texto_hash: string
          texto_original: string | null
          usos: number
        }
        ComputedFields: never
        Insert: {
          criada_em?: string
          explicacao: string
          id?: string
          texto_hash: string
          texto_original?: string | null
          usos?: number
        }
        Update: {
          criada_em?: string
          explicacao?: string
          id?: string
          texto_hash?: string
          texto_original?: string | null
          usos?: number
        }
        Relationships: []
      }
      exportacoes_contabeis: {
        Row: {
          arquivo_url: string | null
          created_at: string
          created_by: string
          formato: string
          id: string
          periodo_fim: string
          periodo_inicio: string
          status: string
          tipos_dados: string[]
        }
        ComputedFields: never
        Insert: {
          arquivo_url?: string | null
          created_at?: string
          created_by: string
          formato?: string
          id?: string
          periodo_fim: string
          periodo_inicio: string
          status?: string
          tipos_dados?: string[]
        }
        Update: {
          arquivo_url?: string | null
          created_at?: string
          created_by?: string
          formato?: string
          id?: string
          periodo_fim?: string
          periodo_inicio?: string
          status?: string
          tipos_dados?: string[]
        }
        Relationships: []
      }
      fatura_itens: {
        Row: {
          created_at: string
          descricao: string
          fatura_id: string
          id: string
          quantidade: number
          valor_total: number | null
          valor_unitario: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          descricao: string
          fatura_id: string
          id?: string
          quantidade?: number
          valor_total?: never
          valor_unitario?: number
        }
        Update: {
          created_at?: string
          descricao?: string
          fatura_id?: string
          id?: string
          quantidade?: number
          valor_total?: never
          valor_unitario?: number
        }
        Relationships: [
          {
            foreignKeyName: "fatura_itens_fatura_id_fkey"
            columns: ["fatura_id"]
            isOneToOne: false
            referencedRelation: "faturas"
            referencedColumns: ["id"]
          },
        ]
      }
      faturas: {
        Row: {
          cliente_id: string | null
          cliente_nome: string
          created_at: string
          created_by: string
          data_emissao: string
          data_vencimento: string
          id: string
          numero: string
          observacoes: string | null
          status: string
          tipo_faturamento: string
          updated_at: string
          valor_total: number
        }
        ComputedFields: never
        Insert: {
          cliente_id?: string | null
          cliente_nome: string
          created_at?: string
          created_by: string
          data_emissao?: string
          data_vencimento: string
          id?: string
          numero?: string
          observacoes?: string | null
          status?: string
          tipo_faturamento?: string
          updated_at?: string
          valor_total?: number
        }
        Update: {
          cliente_id?: string | null
          cliente_nome?: string
          created_at?: string
          created_by?: string
          data_emissao?: string
          data_vencimento?: string
          id?: string
          numero?: string
          observacoes?: string | null
          status?: string
          tipo_faturamento?: string
          updated_at?: string
          valor_total?: number
        }
        Relationships: [
          {
            foreignKeyName: "faturas_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "crm_clientes"
            referencedColumns: ["id"]
          },
        ]
      }
      fin_acordos_judiciais: {
        Row: {
          cliente_advbox_id: number | null
          cliente_documento: string | null
          cliente_nome: string
          created_at: string
          created_by: string | null
          data_acordo: string | null
          deleted_at: string | null
          deleted_by: string | null
          forma_pagamento: string | null
          honorarios_percentual: number | null
          honorarios_valor: number | null
          id: string
          lawsuit_advbox_id: number | null
          numero_processo: string | null
          observacoes: string | null
          parte_contraria: string | null
          status: string
          updated_at: string
          valor_total: number
          vara: string | null
        }
        ComputedFields: never
        Insert: {
          cliente_advbox_id?: number | null
          cliente_documento?: string | null
          cliente_nome: string
          created_at?: string
          created_by?: string | null
          data_acordo?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          forma_pagamento?: string | null
          honorarios_percentual?: number | null
          honorarios_valor?: number | null
          id?: string
          lawsuit_advbox_id?: number | null
          numero_processo?: string | null
          observacoes?: string | null
          parte_contraria?: string | null
          status?: string
          updated_at?: string
          valor_total: number
          vara?: string | null
        }
        Update: {
          cliente_advbox_id?: number | null
          cliente_documento?: string | null
          cliente_nome?: string
          created_at?: string
          created_by?: string | null
          data_acordo?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          forma_pagamento?: string | null
          honorarios_percentual?: number | null
          honorarios_valor?: number | null
          id?: string
          lawsuit_advbox_id?: number | null
          numero_processo?: string | null
          observacoes?: string | null
          parte_contraria?: string | null
          status?: string
          updated_at?: string
          valor_total?: number
          vara?: string | null
        }
        Relationships: []
      }
      fin_acordos_judiciais_parcelas: {
        Row: {
          acordo_id: string
          created_at: string
          data_pagamento: string | null
          data_vencimento: string
          id: string
          numero: number
          observacoes: string | null
          updated_at: string
          valor: number
          valor_pago: number | null
        }
        ComputedFields: never
        Insert: {
          acordo_id: string
          created_at?: string
          data_pagamento?: string | null
          data_vencimento: string
          id?: string
          numero: number
          observacoes?: string | null
          updated_at?: string
          valor: number
          valor_pago?: number | null
        }
        Update: {
          acordo_id?: string
          created_at?: string
          data_pagamento?: string | null
          data_vencimento?: string
          id?: string
          numero?: number
          observacoes?: string | null
          updated_at?: string
          valor?: number
          valor_pago?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "fin_acordos_judiciais_parcelas_acordo_id_fkey"
            columns: ["acordo_id"]
            isOneToOne: false
            referencedRelation: "fin_acordos_judiciais"
            referencedColumns: ["id"]
          },
        ]
      }
      fin_alerts: {
        Row: {
          cliente_advbox_id: number | null
          created_at: string
          id: string
          lancamento_id: string | null
          mensagem: string | null
          metadata: Json | null
          resolvido: boolean
          resolvido_em: string | null
          resolvido_por: string | null
          severidade: string
          tipo: string
          titulo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cliente_advbox_id?: number | null
          created_at?: string
          id?: string
          lancamento_id?: string | null
          mensagem?: string | null
          metadata?: Json | null
          resolvido?: boolean
          resolvido_em?: string | null
          resolvido_por?: string | null
          severidade?: string
          tipo: string
          titulo: string
          updated_at?: string
        }
        Update: {
          cliente_advbox_id?: number | null
          created_at?: string
          id?: string
          lancamento_id?: string | null
          mensagem?: string | null
          metadata?: Json | null
          resolvido?: boolean
          resolvido_em?: string | null
          resolvido_por?: string | null
          severidade?: string
          tipo?: string
          titulo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fin_alerts_cliente_advbox_id_fkey"
            columns: ["cliente_advbox_id"]
            isOneToOne: false
            referencedRelation: "advbox_clients"
            referencedColumns: ["advbox_id"]
          },
          {
            foreignKeyName: "fin_alerts_cliente_advbox_id_fkey"
            columns: ["cliente_advbox_id"]
            isOneToOne: false
            referencedRelation: "v_portal_diagnostico"
            referencedColumns: ["advbox_client_id"]
          },
          {
            foreignKeyName: "fin_alerts_lancamento_id_fkey"
            columns: ["lancamento_id"]
            isOneToOne: false
            referencedRelation: "fin_lancamentos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fin_alerts_lancamento_id_fkey"
            columns: ["lancamento_id"]
            isOneToOne: false
            referencedRelation: "v_fin_cobrancas_problematicas"
            referencedColumns: ["lancamento_id"]
          },
        ]
      }
      fin_api_keys: {
        Row: {
          criado_em: string
          expira_em: string | null
          hash: string
          id: string
          nome: string
          prefixo: string
          revogado_em: string | null
          ultimo_uso_em: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          criado_em?: string
          expira_em?: string | null
          hash: string
          id?: string
          nome: string
          prefixo: string
          revogado_em?: string | null
          ultimo_uso_em?: string | null
          user_id: string
        }
        Update: {
          criado_em?: string
          expira_em?: string | null
          hash?: string
          id?: string
          nome?: string
          prefixo?: string
          revogado_em?: string | null
          ultimo_uso_em?: string | null
          user_id?: string
        }
        Relationships: []
      }
      fin_asaas_sync_runs: {
        Row: {
          clientes_sincronizados: number
          cobrancas_atualizadas: number
          cobrancas_consultadas: number
          cobrancas_novas: number
          created_at: string
          detalhes: NonNullable<Json>
          duplicidades: number
          duracao_ms: number | null
          erro_detalhe: string | null
          erros: number
          finalizado_em: string | null
          id: string
          inconsistencias_abertas: number
          inconsistencias_resolvidas: number
          iniciado_em: string
          janela_fim: string | null
          janela_inicio: string | null
          modo: string
          origem: string | null
          pagamentos_conciliados: number
          situacao: string
          tentativa: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          clientes_sincronizados?: number
          cobrancas_atualizadas?: number
          cobrancas_consultadas?: number
          cobrancas_novas?: number
          created_at?: string
          detalhes?: NonNullable<Json>
          duplicidades?: number
          duracao_ms?: number | null
          erro_detalhe?: string | null
          erros?: number
          finalizado_em?: string | null
          id?: string
          inconsistencias_abertas?: number
          inconsistencias_resolvidas?: number
          iniciado_em?: string
          janela_fim?: string | null
          janela_inicio?: string | null
          modo?: string
          origem?: string | null
          pagamentos_conciliados?: number
          situacao?: string
          tentativa?: number
          updated_at?: string
        }
        Update: {
          clientes_sincronizados?: number
          cobrancas_atualizadas?: number
          cobrancas_consultadas?: number
          cobrancas_novas?: number
          created_at?: string
          detalhes?: NonNullable<Json>
          duplicidades?: number
          duracao_ms?: number | null
          erro_detalhe?: string | null
          erros?: number
          finalizado_em?: string | null
          id?: string
          inconsistencias_abertas?: number
          inconsistencias_resolvidas?: number
          iniciado_em?: string
          janela_fim?: string | null
          janela_inicio?: string | null
          modo?: string
          origem?: string | null
          pagamentos_conciliados?: number
          situacao?: string
          tentativa?: number
          updated_at?: string
        }
        Relationships: []
      }
      fin_asaas_sync_state: {
        Row: {
          consecutive_failures: number
          created_at: string
          id: boolean
          last_error: string | null
          last_run_id: string | null
          last_status: string | null
          last_successful_sync_at: string | null
          last_sync_at: string | null
          running_run_id: string | null
          running_since: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          consecutive_failures?: number
          created_at?: string
          id?: boolean
          last_error?: string | null
          last_run_id?: string | null
          last_status?: string | null
          last_successful_sync_at?: string | null
          last_sync_at?: string | null
          running_run_id?: string | null
          running_since?: string | null
          updated_at?: string
        }
        Update: {
          consecutive_failures?: number
          created_at?: string
          id?: boolean
          last_error?: string | null
          last_run_id?: string | null
          last_status?: string | null
          last_successful_sync_at?: string | null
          last_sync_at?: string | null
          running_run_id?: string | null
          running_since?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fin_asaas_sync_state_last_run_id_fkey"
            columns: ["last_run_id"]
            isOneToOne: false
            referencedRelation: "fin_asaas_sync_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fin_asaas_sync_state_running_run_id_fkey"
            columns: ["running_run_id"]
            isOneToOne: false
            referencedRelation: "fin_asaas_sync_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      fin_audit_log: {
        Row: {
          acao: string
          criterio: string | null
          detalhes: Json | null
          executado_em: string
          executado_por: string | null
          id: string
          qty_afetada: number | null
        }
        ComputedFields: never
        Insert: {
          acao: string
          criterio?: string | null
          detalhes?: Json | null
          executado_em?: string
          executado_por?: string | null
          id?: string
          qty_afetada?: number | null
        }
        Update: {
          acao?: string
          criterio?: string | null
          detalhes?: Json | null
          executado_em?: string
          executado_por?: string | null
          id?: string
          qty_afetada?: number | null
        }
        Relationships: []
      }
      fin_categorias: {
        Row: {
          created_at: string
          id: string
          nome: string
          tipo: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          nome: string
          tipo: string
        }
        Update: {
          created_at?: string
          id?: string
          nome?: string
          tipo?: string
        }
        Relationships: []
      }
      fin_contas: {
        Row: {
          advbox_account_id: number | null
          ativo: boolean
          created_at: string
          id: string
          is_default: boolean
          nome: string
          saldo_inicial: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          advbox_account_id?: number | null
          ativo?: boolean
          created_at?: string
          id?: string
          is_default?: boolean
          nome: string
          saldo_inicial?: number
          updated_at?: string
        }
        Update: {
          advbox_account_id?: number | null
          ativo?: boolean
          created_at?: string
          id?: string
          is_default?: boolean
          nome?: string
          saldo_inicial?: number
          updated_at?: string
        }
        Relationships: []
      }
      fin_contrato_lancamentos: {
        Row: {
          contrato_id: string | null
          created_at: string
          created_by: string | null
          id: string
          lancamento_id: string
          modo: string
        }
        ComputedFields: never
        Insert: {
          contrato_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          lancamento_id: string
          modo?: string
        }
        Update: {
          contrato_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          lancamento_id?: string
          modo?: string
        }
        Relationships: [
          {
            foreignKeyName: "fin_contrato_lancamentos_contrato_id_fkey"
            columns: ["contrato_id"]
            isOneToOne: false
            referencedRelation: "fin_contratos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fin_contrato_lancamentos_lancamento_id_fkey"
            columns: ["lancamento_id"]
            isOneToOne: true
            referencedRelation: "fin_lancamentos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fin_contrato_lancamentos_lancamento_id_fkey"
            columns: ["lancamento_id"]
            isOneToOne: true
            referencedRelation: "v_fin_cobrancas_problematicas"
            referencedColumns: ["lancamento_id"]
          },
        ]
      }
      fin_contratos: {
        Row: {
          base_percentual: string | null
          cliente_advbox_id: number | null
          cliente_nome: string
          created_at: string
          created_by: string | null
          data_contrato: string
          deleted_at: string | null
          descricao: string | null
          id: string
          observacoes: string | null
          percentual: number | null
          status: string
          tipo_honorario: string
          updated_at: string
          valor_total: number | null
        }
        ComputedFields: never
        Insert: {
          base_percentual?: string | null
          cliente_advbox_id?: number | null
          cliente_nome: string
          created_at?: string
          created_by?: string | null
          data_contrato?: string
          deleted_at?: string | null
          descricao?: string | null
          id?: string
          observacoes?: string | null
          percentual?: number | null
          status?: string
          tipo_honorario?: string
          updated_at?: string
          valor_total?: number | null
        }
        Update: {
          base_percentual?: string | null
          cliente_advbox_id?: number | null
          cliente_nome?: string
          created_at?: string
          created_by?: string | null
          data_contrato?: string
          deleted_at?: string | null
          descricao?: string | null
          id?: string
          observacoes?: string | null
          percentual?: number | null
          status?: string
          tipo_honorario?: string
          updated_at?: string
          valor_total?: number | null
        }
        Relationships: []
      }
      fin_despesas_pessoais: {
        Row: {
          categoria: string
          created_at: string
          data: string
          descricao: string
          forma_pagamento: string | null
          id: string
          observacao: string | null
          pago: boolean
          updated_at: string
          user_id: string
          valor: number
        }
        ComputedFields: never
        Insert: {
          categoria?: string
          created_at?: string
          data: string
          descricao: string
          forma_pagamento?: string | null
          id?: string
          observacao?: string | null
          pago?: boolean
          updated_at?: string
          user_id?: string
          valor: number
        }
        Update: {
          categoria?: string
          created_at?: string
          data?: string
          descricao?: string
          forma_pagamento?: string | null
          id?: string
          observacao?: string | null
          pago?: boolean
          updated_at?: string
          user_id?: string
          valor?: number
        }
        Relationships: []
      }
      fin_import_audit_2026_04: {
        Row: {
          acao: string
          advbox_lancamento_id: string | null
          created_at: string
          detalhes: Json | null
          id: string
          pdf_data: string
          pdf_descricao: string
          pdf_seq: number
          pdf_tipo: string
          pdf_valor: number
        }
        ComputedFields: never
        Insert: {
          acao: string
          advbox_lancamento_id?: string | null
          created_at?: string
          detalhes?: Json | null
          id?: string
          pdf_data: string
          pdf_descricao: string
          pdf_seq: number
          pdf_tipo: string
          pdf_valor: number
        }
        Update: {
          acao?: string
          advbox_lancamento_id?: string | null
          created_at?: string
          detalhes?: Json | null
          id?: string
          pdf_data?: string
          pdf_descricao?: string
          pdf_seq?: number
          pdf_tipo?: string
          pdf_valor?: number
        }
        Relationships: []
      }
      fin_inconsistencias: {
        Row: {
          asaas_id: string | null
          cliente_cpf_cnpj: string | null
          cliente_nome: string | null
          correcao: string | null
          created_at: string
          data_pagamento: string | null
          descricao: string | null
          detalhes: Json | null
          detectado_em: string
          divergencia: string | null
          id: string
          lancamento_id: string | null
          resolvido_em: string | null
          situacao: string
          status_gateway: string | null
          status_sistema: string | null
          tipo: string
          updated_at: string
          valor_gateway: number | null
          valor_sistema: number | null
          vencimento: string | null
        }
        ComputedFields: never
        Insert: {
          asaas_id?: string | null
          cliente_cpf_cnpj?: string | null
          cliente_nome?: string | null
          correcao?: string | null
          created_at?: string
          data_pagamento?: string | null
          descricao?: string | null
          detalhes?: Json | null
          detectado_em?: string
          divergencia?: string | null
          id?: string
          lancamento_id?: string | null
          resolvido_em?: string | null
          situacao?: string
          status_gateway?: string | null
          status_sistema?: string | null
          tipo: string
          updated_at?: string
          valor_gateway?: number | null
          valor_sistema?: number | null
          vencimento?: string | null
        }
        Update: {
          asaas_id?: string | null
          cliente_cpf_cnpj?: string | null
          cliente_nome?: string | null
          correcao?: string | null
          created_at?: string
          data_pagamento?: string | null
          descricao?: string | null
          detalhes?: Json | null
          detectado_em?: string
          divergencia?: string | null
          id?: string
          lancamento_id?: string | null
          resolvido_em?: string | null
          situacao?: string
          status_gateway?: string | null
          status_sistema?: string | null
          tipo?: string
          updated_at?: string
          valor_gateway?: number | null
          valor_sistema?: number | null
          vencimento?: string | null
        }
        Relationships: []
      }
      fin_lancamentos: {
        Row: {
          advbox_category_id: number | null
          advbox_cost_center_id: number | null
          advbox_customer_id: number | null
          advbox_transaction_id: string | null
          anexo_urls: string[] | null
          asaas_charge_id: string | null
          banco: string | null
          beneficiario: string | null
          categoria: string | null
          centro_custo_id: string | null
          cliente_advbox_id: number | null
          cliente_nome: string | null
          cliente_nome_manual: boolean
          competencia: string | null
          conta_origem_id: string | null
          created_at: string
          created_by: string | null
          data_pagamento: string | null
          data_vencimento: string | null
          deleted_at: string | null
          deleted_by: string | null
          deleted_reason: string | null
          descricao: string | null
          ente_devedor: string | null
          forma_pagamento: string | null
          funcionario_nome: string | null
          honorarios_contratuais: number | null
          honorarios_sucumbenciais: number | null
          id: string
          juros_percent: number | null
          lawsuit_advbox_id: number | null
          multa_percent: number | null
          numero_documento: string | null
          observacoes: string | null
          origem: string
          parent_lancamento_id: string | null
          pendente_sync_advbox: boolean
          processo_id: string | null
          reembolsado_em: string | null
          reembolsavel: boolean | null
          repetir_meses: number | null
          responsavel: string | null
          sigilo: boolean | null
          status: string
          subtipo_despesa: string | null
          subtipo_receita: string | null
          sync_attempted_at: string | null
          sync_error: string | null
          tipo: string
          tipo_recebimento:
            | Database["public"]["Enums"]["tipo_recebimento_enum"]
            | null
          updated_at: string
          valor: number
          valor_bruto: number | null
          valor_juros: number | null
          valor_liquido: number | null
        }
        ComputedFields: never
        Insert: {
          advbox_category_id?: number | null
          advbox_cost_center_id?: number | null
          advbox_customer_id?: number | null
          advbox_transaction_id?: string | null
          anexo_urls?: string[] | null
          asaas_charge_id?: string | null
          banco?: string | null
          beneficiario?: string | null
          categoria?: string | null
          centro_custo_id?: string | null
          cliente_advbox_id?: number | null
          cliente_nome?: string | null
          cliente_nome_manual?: boolean
          competencia?: string | null
          conta_origem_id?: string | null
          created_at?: string
          created_by?: string | null
          data_pagamento?: string | null
          data_vencimento?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          deleted_reason?: string | null
          descricao?: string | null
          ente_devedor?: string | null
          forma_pagamento?: string | null
          funcionario_nome?: string | null
          honorarios_contratuais?: number | null
          honorarios_sucumbenciais?: number | null
          id?: string
          juros_percent?: number | null
          lawsuit_advbox_id?: number | null
          multa_percent?: number | null
          numero_documento?: string | null
          observacoes?: string | null
          origem?: string
          parent_lancamento_id?: string | null
          pendente_sync_advbox?: boolean
          processo_id?: string | null
          reembolsado_em?: string | null
          reembolsavel?: boolean | null
          repetir_meses?: number | null
          responsavel?: string | null
          sigilo?: boolean | null
          status?: string
          subtipo_despesa?: string | null
          subtipo_receita?: string | null
          sync_attempted_at?: string | null
          sync_error?: string | null
          tipo: string
          tipo_recebimento?:
            | Database["public"]["Enums"]["tipo_recebimento_enum"]
            | null
          updated_at?: string
          valor?: number
          valor_bruto?: number | null
          valor_juros?: number | null
          valor_liquido?: number | null
        }
        Update: {
          advbox_category_id?: number | null
          advbox_cost_center_id?: number | null
          advbox_customer_id?: number | null
          advbox_transaction_id?: string | null
          anexo_urls?: string[] | null
          asaas_charge_id?: string | null
          banco?: string | null
          beneficiario?: string | null
          categoria?: string | null
          centro_custo_id?: string | null
          cliente_advbox_id?: number | null
          cliente_nome?: string | null
          cliente_nome_manual?: boolean
          competencia?: string | null
          conta_origem_id?: string | null
          created_at?: string
          created_by?: string | null
          data_pagamento?: string | null
          data_vencimento?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          deleted_reason?: string | null
          descricao?: string | null
          ente_devedor?: string | null
          forma_pagamento?: string | null
          funcionario_nome?: string | null
          honorarios_contratuais?: number | null
          honorarios_sucumbenciais?: number | null
          id?: string
          juros_percent?: number | null
          lawsuit_advbox_id?: number | null
          multa_percent?: number | null
          numero_documento?: string | null
          observacoes?: string | null
          origem?: string
          parent_lancamento_id?: string | null
          pendente_sync_advbox?: boolean
          processo_id?: string | null
          reembolsado_em?: string | null
          reembolsavel?: boolean | null
          repetir_meses?: number | null
          responsavel?: string | null
          sigilo?: boolean | null
          status?: string
          subtipo_despesa?: string | null
          subtipo_receita?: string | null
          sync_attempted_at?: string | null
          sync_error?: string | null
          tipo?: string
          tipo_recebimento?:
            | Database["public"]["Enums"]["tipo_recebimento_enum"]
            | null
          updated_at?: string
          valor?: number
          valor_bruto?: number | null
          valor_juros?: number | null
          valor_liquido?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "fin_lancamentos_centro_custo_id_fkey"
            columns: ["centro_custo_id"]
            isOneToOne: false
            referencedRelation: "centros_custo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fin_lancamentos_cliente_advbox_id_fkey"
            columns: ["cliente_advbox_id"]
            isOneToOne: false
            referencedRelation: "advbox_clients"
            referencedColumns: ["advbox_id"]
          },
          {
            foreignKeyName: "fin_lancamentos_cliente_advbox_id_fkey"
            columns: ["cliente_advbox_id"]
            isOneToOne: false
            referencedRelation: "v_portal_diagnostico"
            referencedColumns: ["advbox_client_id"]
          },
          {
            foreignKeyName: "fin_lancamentos_conta_origem_id_fkey"
            columns: ["conta_origem_id"]
            isOneToOne: false
            referencedRelation: "fin_contas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fin_lancamentos_lawsuit_advbox_id_fkey"
            columns: ["lawsuit_advbox_id"]
            isOneToOne: false
            referencedRelation: "advbox_lawsuits"
            referencedColumns: ["advbox_id"]
          },
          {
            foreignKeyName: "fin_lancamentos_parent_lancamento_id_fkey"
            columns: ["parent_lancamento_id"]
            isOneToOne: false
            referencedRelation: "fin_lancamentos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fin_lancamentos_parent_lancamento_id_fkey"
            columns: ["parent_lancamento_id"]
            isOneToOne: false
            referencedRelation: "v_fin_cobrancas_problematicas"
            referencedColumns: ["lancamento_id"]
          },
        ]
      }
      fin_notas_config: {
        Row: {
          ativado_em: string | null
          ativado_por: string | null
          descricao_padrao: string | null
          emissao_automatica: boolean
          envio_dias_uteis: boolean
          envio_horario_fim: string
          envio_horario_inicio: string
          envio_ia_personalizar: boolean
          envio_mensagem_modelo: string | null
          envio_modo: string
          envio_whatsapp_automatico: boolean
          id: number
          impostos: NonNullable<Json>
          impressao_automatica: boolean
          incluir_baixas_manuais: boolean
          municipal_service_code: string | null
          municipal_service_id: string | null
          municipal_service_name: string | null
          observacoes_padrao: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          ativado_em?: string | null
          ativado_por?: string | null
          descricao_padrao?: string | null
          emissao_automatica?: boolean
          envio_dias_uteis?: boolean
          envio_horario_fim?: string
          envio_horario_inicio?: string
          envio_ia_personalizar?: boolean
          envio_mensagem_modelo?: string | null
          envio_modo?: string
          envio_whatsapp_automatico?: boolean
          id?: number
          impostos?: NonNullable<Json>
          impressao_automatica?: boolean
          incluir_baixas_manuais?: boolean
          municipal_service_code?: string | null
          municipal_service_id?: string | null
          municipal_service_name?: string | null
          observacoes_padrao?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          ativado_em?: string | null
          ativado_por?: string | null
          descricao_padrao?: string | null
          emissao_automatica?: boolean
          envio_dias_uteis?: boolean
          envio_horario_fim?: string
          envio_horario_inicio?: string
          envio_ia_personalizar?: boolean
          envio_mensagem_modelo?: string | null
          envio_modo?: string
          envio_whatsapp_automatico?: boolean
          id?: number
          impostos?: NonNullable<Json>
          impressao_automatica?: boolean
          incluir_baixas_manuais?: boolean
          municipal_service_code?: string | null
          municipal_service_id?: string | null
          municipal_service_name?: string | null
          observacoes_padrao?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      fin_notas_fiscais: {
        Row: {
          asaas_customer_id: string | null
          asaas_invoice_id: string | null
          asaas_payment_id: string | null
          baixa_desfeita_em: string | null
          baixa_em: string | null
          baixa_por: string | null
          cancelada_em: string | null
          codigo_verificacao: string | null
          created_at: string
          criado_por: string | null
          customer_name: string | null
          data_efetiva: string | null
          descricao_servico: string | null
          enviada_em: string | null
          enviar_apos: string | null
          envio_erro: string | null
          envio_mensagem: string | null
          envio_status: string | null
          envio_telefone: string | null
          erro: string | null
          id: string
          impostos: Json | null
          impressa_em: string | null
          lancamento_id: string | null
          liberada_por: string | null
          motivo_cancelamento: string | null
          municipal_service_code: string | null
          municipal_service_id: string | null
          municipal_service_name: string | null
          na_fila_impressao: boolean
          numero: string | null
          observacoes: string | null
          origem: string
          payload: Json | null
          pdf_storage_path: string | null
          pdf_url: string | null
          processando_em: string | null
          status: string
          substitui_nota_id: string | null
          tentativas: number
          updated_at: string
          valor: number
          xml_url: string | null
        }
        ComputedFields: never
        Insert: {
          asaas_customer_id?: string | null
          asaas_invoice_id?: string | null
          asaas_payment_id?: string | null
          baixa_desfeita_em?: string | null
          baixa_em?: string | null
          baixa_por?: string | null
          cancelada_em?: string | null
          codigo_verificacao?: string | null
          created_at?: string
          criado_por?: string | null
          customer_name?: string | null
          data_efetiva?: string | null
          descricao_servico?: string | null
          enviada_em?: string | null
          enviar_apos?: string | null
          envio_erro?: string | null
          envio_mensagem?: string | null
          envio_status?: string | null
          envio_telefone?: string | null
          erro?: string | null
          id?: string
          impostos?: Json | null
          impressa_em?: string | null
          lancamento_id?: string | null
          liberada_por?: string | null
          motivo_cancelamento?: string | null
          municipal_service_code?: string | null
          municipal_service_id?: string | null
          municipal_service_name?: string | null
          na_fila_impressao?: boolean
          numero?: string | null
          observacoes?: string | null
          origem?: string
          payload?: Json | null
          pdf_storage_path?: string | null
          pdf_url?: string | null
          processando_em?: string | null
          status?: string
          substitui_nota_id?: string | null
          tentativas?: number
          updated_at?: string
          valor: number
          xml_url?: string | null
        }
        Update: {
          asaas_customer_id?: string | null
          asaas_invoice_id?: string | null
          asaas_payment_id?: string | null
          baixa_desfeita_em?: string | null
          baixa_em?: string | null
          baixa_por?: string | null
          cancelada_em?: string | null
          codigo_verificacao?: string | null
          created_at?: string
          criado_por?: string | null
          customer_name?: string | null
          data_efetiva?: string | null
          descricao_servico?: string | null
          enviada_em?: string | null
          enviar_apos?: string | null
          envio_erro?: string | null
          envio_mensagem?: string | null
          envio_status?: string | null
          envio_telefone?: string | null
          erro?: string | null
          id?: string
          impostos?: Json | null
          impressa_em?: string | null
          lancamento_id?: string | null
          liberada_por?: string | null
          motivo_cancelamento?: string | null
          municipal_service_code?: string | null
          municipal_service_id?: string | null
          municipal_service_name?: string | null
          na_fila_impressao?: boolean
          numero?: string | null
          observacoes?: string | null
          origem?: string
          payload?: Json | null
          pdf_storage_path?: string | null
          pdf_url?: string | null
          processando_em?: string | null
          status?: string
          substitui_nota_id?: string | null
          tentativas?: number
          updated_at?: string
          valor?: number
          xml_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fin_notas_fiscais_substitui_nota_id_fkey"
            columns: ["substitui_nota_id"]
            isOneToOne: false
            referencedRelation: "fin_notas_fiscais"
            referencedColumns: ["id"]
          },
        ]
      }
      fin_notas_fiscais_eventos: {
        Row: {
          asaas_invoice_id: string | null
          created_at: string
          detalhes: Json | null
          event_id: string | null
          id: string
          mensagem: string | null
          nota_id: string | null
          status_anterior: string | null
          status_novo: string | null
          tipo: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          asaas_invoice_id?: string | null
          created_at?: string
          detalhes?: Json | null
          event_id?: string | null
          id?: string
          mensagem?: string | null
          nota_id?: string | null
          status_anterior?: string | null
          status_novo?: string | null
          tipo: string
          user_id?: string | null
        }
        Update: {
          asaas_invoice_id?: string | null
          created_at?: string
          detalhes?: Json | null
          event_id?: string | null
          id?: string
          mensagem?: string | null
          nota_id?: string | null
          status_anterior?: string | null
          status_novo?: string | null
          tipo?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fin_notas_fiscais_eventos_nota_id_fkey"
            columns: ["nota_id"]
            isOneToOne: false
            referencedRelation: "fin_notas_fiscais"
            referencedColumns: ["id"]
          },
        ]
      }
      fin_sync_exclusions: {
        Row: {
          cliente_nome: string | null
          created_at: string
          data_referencia: string | null
          deleted_at: string
          deleted_by: string | null
          external_id: string
          id: string
          lancamento_id: string | null
          reason: string | null
          source: string
          valor: number | null
        }
        ComputedFields: never
        Insert: {
          cliente_nome?: string | null
          created_at?: string
          data_referencia?: string | null
          deleted_at?: string
          deleted_by?: string | null
          external_id: string
          id?: string
          lancamento_id?: string | null
          reason?: string | null
          source: string
          valor?: number | null
        }
        Update: {
          cliente_nome?: string | null
          created_at?: string
          data_referencia?: string | null
          deleted_at?: string
          deleted_by?: string | null
          external_id?: string
          id?: string
          lancamento_id?: string | null
          reason?: string | null
          source?: string
          valor?: number | null
        }
        Relationships: []
      }
      financial_permissions: {
        Row: {
          created_at: string
          financial_access: boolean
          financial_role: string
          granted_by: string | null
          id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          financial_access?: boolean
          financial_role?: string
          granted_by?: string | null
          id?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          financial_access?: boolean
          financial_role?: string
          granted_by?: string | null
          id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      flow_api_calls: {
        Row: {
          created_at: string
          duracao_ms: number | null
          endpoint: string
          erro: string | null
          id: number
          metodo: string
          ok: boolean
          status: number | null
          tentativa: number
          tick_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          duracao_ms?: number | null
          endpoint: string
          erro?: string | null
          id?: number
          metodo?: string
          ok?: boolean
          status?: number | null
          tentativa?: number
          tick_id?: string | null
        }
        Update: {
          created_at?: string
          duracao_ms?: number | null
          endpoint?: string
          erro?: string | null
          id?: number
          metodo?: string
          ok?: boolean
          status?: number | null
          tentativa?: number
          tick_id?: string | null
        }
        Relationships: []
      }
      flow_audit_log: {
        Row: {
          acao: string
          actor_id: string | null
          created_at: string
          detalhes: NonNullable<Json>
          entidade: string
          entidade_id: string | null
          entidade_nome: string | null
          id: string
          justificativa: string | null
        }
        ComputedFields: never
        Insert: {
          acao: string
          actor_id?: string | null
          created_at?: string
          detalhes?: NonNullable<Json>
          entidade: string
          entidade_id?: string | null
          entidade_nome?: string | null
          id?: string
          justificativa?: string | null
        }
        Update: {
          acao?: string
          actor_id?: string | null
          created_at?: string
          detalhes?: NonNullable<Json>
          entidade?: string
          entidade_id?: string | null
          entidade_nome?: string | null
          id?: string
          justificativa?: string | null
        }
        Relationships: []
      }
      flow_classifications: {
        Row: {
          cache_hit: boolean
          confianca: number | null
          created_at: string
          custo_estimado: number | null
          entrada_resumo: string | null
          erro: string | null
          id: string
          justificativa: string | null
          latencia_ms: number | null
          modelo: string | null
          origem: string
          outcome_key: string | null
          outcomes_permitidos: string[]
          provedor: string | null
          run_id: string | null
          run_task_id: string | null
          step_id: string | null
          step_key: string | null
          tentativas: number
          texto_hash: string | null
          tokens_entrada: number | null
          tokens_saida: number | null
        }
        ComputedFields: never
        Insert: {
          cache_hit?: boolean
          confianca?: number | null
          created_at?: string
          custo_estimado?: number | null
          entrada_resumo?: string | null
          erro?: string | null
          id?: string
          justificativa?: string | null
          latencia_ms?: number | null
          modelo?: string | null
          origem?: string
          outcome_key?: string | null
          outcomes_permitidos?: string[]
          provedor?: string | null
          run_id?: string | null
          run_task_id?: string | null
          step_id?: string | null
          step_key?: string | null
          tentativas?: number
          texto_hash?: string | null
          tokens_entrada?: number | null
          tokens_saida?: number | null
        }
        Update: {
          cache_hit?: boolean
          confianca?: number | null
          created_at?: string
          custo_estimado?: number | null
          entrada_resumo?: string | null
          erro?: string | null
          id?: string
          justificativa?: string | null
          latencia_ms?: number | null
          modelo?: string | null
          origem?: string
          outcome_key?: string | null
          outcomes_permitidos?: string[]
          provedor?: string | null
          run_id?: string | null
          run_task_id?: string | null
          step_id?: string | null
          step_key?: string | null
          tentativas?: number
          texto_hash?: string | null
          tokens_entrada?: number | null
          tokens_saida?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "flow_classifications_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "flow_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "flow_classifications_run_task_id_fkey"
            columns: ["run_task_id"]
            isOneToOne: false
            referencedRelation: "flow_run_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      flow_definitions: {
        Row: {
          area: string | null
          created_at: string
          created_by: string | null
          current_version_id: string | null
          descricao: string | null
          id: string
          nome: string
          status: Database["public"]["Enums"]["flow_status"]
          template_id: string | null
          template_instalado_em: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          area?: string | null
          created_at?: string
          created_by?: string | null
          current_version_id?: string | null
          descricao?: string | null
          id?: string
          nome: string
          status?: Database["public"]["Enums"]["flow_status"]
          template_id?: string | null
          template_instalado_em?: string | null
          updated_at?: string
        }
        Update: {
          area?: string | null
          created_at?: string
          created_by?: string | null
          current_version_id?: string | null
          descricao?: string | null
          id?: string
          nome?: string
          status?: Database["public"]["Enums"]["flow_status"]
          template_id?: string | null
          template_instalado_em?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "flow_definitions_current_version_fk"
            columns: ["current_version_id"]
            isOneToOne: false
            referencedRelation: "flow_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      flow_engine_config: {
        Row: {
          alerta_ultimo_em: string | null
          created_at: string
          delay_between_requests_ms: number
          ia_timeout_ms: number
          id: string
          lease_seconds: number
          limiar_confianca: number
          max_classificacoes_por_tick: number
          max_novos_processos_por_tick: number
          max_tarefas_criadas_por_tick: number
          max_tarefas_por_hora: number
          modelo_ia: string | null
          modo: string
          orcamento_chamadas_por_janela: number
          pausa_motivo: string | null
          pausado_em: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          alerta_ultimo_em?: string | null
          created_at?: string
          delay_between_requests_ms?: number
          ia_timeout_ms?: number
          id?: string
          lease_seconds?: number
          limiar_confianca?: number
          max_classificacoes_por_tick?: number
          max_novos_processos_por_tick?: number
          max_tarefas_criadas_por_tick?: number
          max_tarefas_por_hora?: number
          modelo_ia?: string | null
          modo?: string
          orcamento_chamadas_por_janela?: number
          pausa_motivo?: string | null
          pausado_em?: string | null
          updated_at?: string
        }
        Update: {
          alerta_ultimo_em?: string | null
          created_at?: string
          delay_between_requests_ms?: number
          ia_timeout_ms?: number
          id?: string
          lease_seconds?: number
          limiar_confianca?: number
          max_classificacoes_por_tick?: number
          max_novos_processos_por_tick?: number
          max_tarefas_criadas_por_tick?: number
          max_tarefas_por_hora?: number
          modelo_ia?: string | null
          modo?: string
          orcamento_chamadas_por_janela?: number
          pausa_motivo?: string | null
          pausado_em?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      flow_exceptions: {
        Row: {
          created_at: string
          id: string
          mensagem: string
          payload: NonNullable<Json>
          resolvido_em: string | null
          resolvido_por: string | null
          run_id: string | null
          run_task_id: string | null
          severidade: string
          status: Database["public"]["Enums"]["flow_exception_status"]
          tipo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          mensagem: string
          payload?: NonNullable<Json>
          resolvido_em?: string | null
          resolvido_por?: string | null
          run_id?: string | null
          run_task_id?: string | null
          severidade?: string
          status?: Database["public"]["Enums"]["flow_exception_status"]
          tipo: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          mensagem?: string
          payload?: NonNullable<Json>
          resolvido_em?: string | null
          resolvido_por?: string | null
          run_id?: string | null
          run_task_id?: string | null
          severidade?: string
          status?: Database["public"]["Enums"]["flow_exception_status"]
          tipo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "flow_exceptions_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "flow_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "flow_exceptions_run_task_id_fkey"
            columns: ["run_task_id"]
            isOneToOne: false
            referencedRelation: "flow_run_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      flow_ia_cache: {
        Row: {
          chave: string
          confianca: number
          created_at: string
          hits: number
          id: string
          justificativa: string | null
          modelo: string | null
          outcome_key: string
          outcomes_hash: string | null
          step_key: string | null
          texto_hash: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          chave: string
          confianca?: number
          created_at?: string
          hits?: number
          id?: string
          justificativa?: string | null
          modelo?: string | null
          outcome_key: string
          outcomes_hash?: string | null
          step_key?: string | null
          texto_hash: string
          updated_at?: string
        }
        Update: {
          chave?: string
          confianca?: number
          created_at?: string
          hits?: number
          id?: string
          justificativa?: string | null
          modelo?: string | null
          outcome_key?: string
          outcomes_hash?: string | null
          step_key?: string | null
          texto_hash?: string
          updated_at?: string
        }
        Relationships: []
      }
      flow_ia_usage: {
        Row: {
          cache_hits: number
          chamadas: number
          custo_estimado: number
          dia: string
          tokens_entrada: number
          tokens_saida: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cache_hits?: number
          chamadas?: number
          custo_estimado?: number
          dia?: string
          tokens_entrada?: number
          tokens_saida?: number
          updated_at?: string
        }
        Update: {
          cache_hits?: number
          chamadas?: number
          custo_estimado?: number
          dia?: string
          tokens_entrada?: number
          tokens_saida?: number
          updated_at?: string
        }
        Relationships: []
      }
      flow_lawsuits_sem_fluxo: {
        Row: {
          advbox_lawsuit_id: number
          area: string | null
          cliente_nome: string | null
          created_at: string
          grupo_texto: string | null
          processo_numero: string | null
          tipo_texto: string | null
          updated_at: string
          vezes: number
          visto_em: string
        }
        ComputedFields: never
        Insert: {
          advbox_lawsuit_id: number
          area?: string | null
          cliente_nome?: string | null
          created_at?: string
          grupo_texto?: string | null
          processo_numero?: string | null
          tipo_texto?: string | null
          updated_at?: string
          vezes?: number
          visto_em?: string
        }
        Update: {
          advbox_lawsuit_id?: number
          area?: string | null
          cliente_nome?: string | null
          created_at?: string
          grupo_texto?: string | null
          processo_numero?: string | null
          tipo_texto?: string | null
          updated_at?: string
          vezes?: number
          visto_em?: string
        }
        Relationships: []
      }
      flow_learning_examples: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          origem: string
          outcome_key: string
          run_task_id: string | null
          step_id: string | null
          step_key: string | null
          texto: string
          version_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          origem?: string
          outcome_key: string
          run_task_id?: string | null
          step_id?: string | null
          step_key?: string | null
          texto: string
          version_id?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          origem?: string
          outcome_key?: string
          run_task_id?: string | null
          step_id?: string | null
          step_key?: string | null
          texto?: string
          version_id?: string | null
        }
        Relationships: []
      }
      flow_run_events: {
        Row: {
          created_at: string
          id: string
          ocorrido_em: string
          payload: NonNullable<Json>
          run_id: string
          tipo: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          ocorrido_em?: string
          payload?: NonNullable<Json>
          run_id: string
          tipo: string
        }
        Update: {
          created_at?: string
          id?: string
          ocorrido_em?: string
          payload?: NonNullable<Json>
          run_id?: string
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "flow_run_events_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "flow_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      flow_run_tasks: {
        Row: {
          advbox_post_id: number | null
          advbox_task_type_id: number | null
          ausente_ciclos: number
          concluido_em: string | null
          concluido_por_advbox_user_id: number | null
          created_at: string
          criado_em: string | null
          id: string
          idempotency_key: string
          outcome_confianca: number | null
          outcome_decidido_em: string | null
          outcome_justificativa: string | null
          outcome_key: string | null
          outcome_modelo: string | null
          outcome_origem:
            | Database["public"]["Enums"]["flow_classification_source"]
            | null
          payload_enviado: Json | null
          prazo_final: string | null
          prazo_interno: string | null
          responsavel_advbox_user_id: number | null
          resposta_advbox: Json | null
          run_id: string
          simulado: boolean
          status: string
          step_key: string
          tentativas: number
          texto_conclusao_bruto: string | null
          ultimo_erro: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          advbox_post_id?: number | null
          advbox_task_type_id?: number | null
          ausente_ciclos?: number
          concluido_em?: string | null
          concluido_por_advbox_user_id?: number | null
          created_at?: string
          criado_em?: string | null
          id?: string
          idempotency_key: string
          outcome_confianca?: number | null
          outcome_decidido_em?: string | null
          outcome_justificativa?: string | null
          outcome_key?: string | null
          outcome_modelo?: string | null
          outcome_origem?:
            | Database["public"]["Enums"]["flow_classification_source"]
            | null
          payload_enviado?: Json | null
          prazo_final?: string | null
          prazo_interno?: string | null
          responsavel_advbox_user_id?: number | null
          resposta_advbox?: Json | null
          run_id: string
          simulado?: boolean
          status?: string
          step_key: string
          tentativas?: number
          texto_conclusao_bruto?: string | null
          ultimo_erro?: string | null
          updated_at?: string
        }
        Update: {
          advbox_post_id?: number | null
          advbox_task_type_id?: number | null
          ausente_ciclos?: number
          concluido_em?: string | null
          concluido_por_advbox_user_id?: number | null
          created_at?: string
          criado_em?: string | null
          id?: string
          idempotency_key?: string
          outcome_confianca?: number | null
          outcome_decidido_em?: string | null
          outcome_justificativa?: string | null
          outcome_key?: string | null
          outcome_modelo?: string | null
          outcome_origem?:
            | Database["public"]["Enums"]["flow_classification_source"]
            | null
          payload_enviado?: Json | null
          prazo_final?: string | null
          prazo_interno?: string | null
          responsavel_advbox_user_id?: number | null
          resposta_advbox?: Json | null
          run_id?: string
          simulado?: boolean
          status?: string
          step_key?: string
          tentativas?: number
          texto_conclusao_bruto?: string | null
          ultimo_erro?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "flow_run_tasks_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "flow_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      flow_runs: {
        Row: {
          advbox_customer_id: number | null
          advbox_lawsuit_id: number
          cliente_nome: string | null
          concluido_em: string | null
          created_at: string
          current_step_key: string | null
          flow_id: string
          id: string
          iniciado_em: string
          processo_numero: string | null
          status: Database["public"]["Enums"]["flow_run_status"]
          updated_at: string
          version_id: string
        }
        ComputedFields: never
        Insert: {
          advbox_customer_id?: number | null
          advbox_lawsuit_id: number
          cliente_nome?: string | null
          concluido_em?: string | null
          created_at?: string
          current_step_key?: string | null
          flow_id: string
          id?: string
          iniciado_em?: string
          processo_numero?: string | null
          status?: Database["public"]["Enums"]["flow_run_status"]
          updated_at?: string
          version_id: string
        }
        Update: {
          advbox_customer_id?: number | null
          advbox_lawsuit_id?: number
          cliente_nome?: string | null
          concluido_em?: string | null
          created_at?: string
          current_step_key?: string | null
          flow_id?: string
          id?: string
          iniciado_em?: string
          processo_numero?: string | null
          status?: Database["public"]["Enums"]["flow_run_status"]
          updated_at?: string
          version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "flow_runs_flow_id_fkey"
            columns: ["flow_id"]
            isOneToOne: false
            referencedRelation: "flow_definitions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "flow_runs_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: false
            referencedRelation: "flow_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      flow_step_outcomes: {
        Row: {
          created_at: string
          exemplos: string[]
          id: string
          ordem: number
          outcome_key: string
          proximo_step_key: string | null
          rotulo: string
          sinonimos: string[]
          step_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          exemplos?: string[]
          id?: string
          ordem?: number
          outcome_key: string
          proximo_step_key?: string | null
          rotulo: string
          sinonimos?: string[]
          step_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          exemplos?: string[]
          id?: string
          ordem?: number
          outcome_key?: string
          proximo_step_key?: string | null
          rotulo?: string
          sinonimos?: string[]
          step_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "flow_step_outcomes_step_id_fkey"
            columns: ["step_id"]
            isOneToOne: false
            referencedRelation: "flow_steps"
            referencedColumns: ["id"]
          },
        ]
      }
      flow_steps: {
        Row: {
          config: NonNullable<Json>
          created_at: string
          id: string
          ordem: number
          step_key: string
          tipo: Database["public"]["Enums"]["flow_step_type"]
          updated_at: string
          version_id: string
        }
        ComputedFields: never
        Insert: {
          config?: NonNullable<Json>
          created_at?: string
          id?: string
          ordem?: number
          step_key: string
          tipo: Database["public"]["Enums"]["flow_step_type"]
          updated_at?: string
          version_id: string
        }
        Update: {
          config?: NonNullable<Json>
          created_at?: string
          id?: string
          ordem?: number
          step_key?: string
          tipo?: Database["public"]["Enums"]["flow_step_type"]
          updated_at?: string
          version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "flow_steps_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: false
            referencedRelation: "flow_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      flow_sync_state: {
        Row: {
          chamadas_janela: number
          created_at: string
          cursor_extra: NonNullable<Json>
          duracao_ms: number | null
          id: string
          itens_processados: number
          janela_inicio: string | null
          last_offset: number
          last_processed_at: string | null
          last_run_at: string | null
          last_run_message: string | null
          last_run_status: string | null
          last_seen_advbox_id: number | null
          lock_expires_at: string | null
          lock_holder: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          chamadas_janela?: number
          created_at?: string
          cursor_extra?: NonNullable<Json>
          duracao_ms?: number | null
          id: string
          itens_processados?: number
          janela_inicio?: string | null
          last_offset?: number
          last_processed_at?: string | null
          last_run_at?: string | null
          last_run_message?: string | null
          last_run_status?: string | null
          last_seen_advbox_id?: number | null
          lock_expires_at?: string | null
          lock_holder?: string | null
          updated_at?: string
        }
        Update: {
          chamadas_janela?: number
          created_at?: string
          cursor_extra?: NonNullable<Json>
          duracao_ms?: number | null
          id?: string
          itens_processados?: number
          janela_inicio?: string | null
          last_offset?: number
          last_processed_at?: string | null
          last_run_at?: string | null
          last_run_message?: string | null
          last_run_status?: string | null
          last_seen_advbox_id?: number | null
          lock_expires_at?: string | null
          lock_holder?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      flow_triggers: {
        Row: {
          ativo: boolean
          created_at: string
          flow_id: string
          id: string
          kind: Database["public"]["Enums"]["flow_trigger_kind"]
          prioridade: number
          updated_at: string
          valor_id: number | null
          valor_texto: string | null
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          created_at?: string
          flow_id: string
          id?: string
          kind: Database["public"]["Enums"]["flow_trigger_kind"]
          prioridade?: number
          updated_at?: string
          valor_id?: number | null
          valor_texto?: string | null
        }
        Update: {
          ativo?: boolean
          created_at?: string
          flow_id?: string
          id?: string
          kind?: Database["public"]["Enums"]["flow_trigger_kind"]
          prioridade?: number
          updated_at?: string
          valor_id?: number | null
          valor_texto?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "flow_triggers_flow_id_fkey"
            columns: ["flow_id"]
            isOneToOne: false
            referencedRelation: "flow_definitions"
            referencedColumns: ["id"]
          },
        ]
      }
      flow_versions: {
        Row: {
          created_at: string
          flow_id: string
          graph: NonNullable<Json>
          id: string
          notas: string | null
          numero_versao: number
          publicado_em: string | null
          publicado_por: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          flow_id: string
          graph?: NonNullable<Json>
          id?: string
          notas?: string | null
          numero_versao: number
          publicado_em?: string | null
          publicado_por?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          flow_id?: string
          graph?: NonNullable<Json>
          id?: string
          notas?: string | null
          numero_versao?: number
          publicado_em?: string | null
          publicado_por?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "flow_versions_flow_id_fkey"
            columns: ["flow_id"]
            isOneToOne: false
            referencedRelation: "flow_definitions"
            referencedColumns: ["id"]
          },
        ]
      }
      form_advbox_cadastros: {
        Row: {
          acao: string
          advbox_customer_id: number | null
          cpf_digits: string | null
          created_at: string
          id: string
          mensagem: string | null
          resposta_id: string
          resultado: string
          user_email: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          acao: string
          advbox_customer_id?: number | null
          cpf_digits?: string | null
          created_at?: string
          id?: string
          mensagem?: string | null
          resposta_id: string
          resultado: string
          user_email?: string | null
          user_id?: string | null
        }
        Update: {
          acao?: string
          advbox_customer_id?: number | null
          cpf_digits?: string | null
          created_at?: string
          id?: string
          mensagem?: string | null
          resposta_id?: string
          resultado?: string
          user_email?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "form_advbox_cadastros_resposta_id_fkey"
            columns: ["resposta_id"]
            isOneToOne: false
            referencedRelation: "form_respostas"
            referencedColumns: ["id"]
          },
        ]
      }
      form_campos: {
        Row: {
          ajuda: string | null
          ativo: boolean
          chave: string
          condicao_chave: string | null
          condicao_valores: NonNullable<Json>
          created_at: string
          etapa: number
          etapa_titulo: string | null
          formulario_id: string
          id: string
          obrigatorio: boolean
          opcoes: NonNullable<Json>
          ordem: number
          rotulo: string
          tipo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ajuda?: string | null
          ativo?: boolean
          chave: string
          condicao_chave?: string | null
          condicao_valores?: NonNullable<Json>
          created_at?: string
          etapa?: number
          etapa_titulo?: string | null
          formulario_id: string
          id?: string
          obrigatorio?: boolean
          opcoes?: NonNullable<Json>
          ordem?: number
          rotulo: string
          tipo?: string
          updated_at?: string
        }
        Update: {
          ajuda?: string | null
          ativo?: boolean
          chave?: string
          condicao_chave?: string | null
          condicao_valores?: NonNullable<Json>
          created_at?: string
          etapa?: number
          etapa_titulo?: string | null
          formulario_id?: string
          id?: string
          obrigatorio?: boolean
          opcoes?: NonNullable<Json>
          ordem?: number
          rotulo?: string
          tipo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "form_campos_formulario_id_fkey"
            columns: ["formulario_id"]
            isOneToOne: false
            referencedRelation: "form_formularios"
            referencedColumns: ["id"]
          },
        ]
      }
      form_config: {
        Row: {
          consentimento_texto: string
          formatos_permitidos: NonNullable<Json>
          id: boolean
          max_arquivos: number
          mensagem_final: string
          mensagem_inicial: string
          notificar_emails: NonNullable<Json>
          obrigatorios_padrao: NonNullable<Json>
          retencao_dias: number
          tamanho_max_mb: number
          updated_at: string
          updated_by: string | null
          validade_dias: number
        }
        ComputedFields: never
        Insert: {
          consentimento_texto?: string
          formatos_permitidos?: NonNullable<Json>
          id?: boolean
          max_arquivos?: number
          mensagem_final?: string
          mensagem_inicial?: string
          notificar_emails?: NonNullable<Json>
          obrigatorios_padrao?: NonNullable<Json>
          retencao_dias?: number
          tamanho_max_mb?: number
          updated_at?: string
          updated_by?: string | null
          validade_dias?: number
        }
        Update: {
          consentimento_texto?: string
          formatos_permitidos?: NonNullable<Json>
          id?: boolean
          max_arquivos?: number
          mensagem_final?: string
          mensagem_inicial?: string
          notificar_emails?: NonNullable<Json>
          obrigatorios_padrao?: NonNullable<Json>
          retencao_dias?: number
          tamanho_max_mb?: number
          updated_at?: string
          updated_by?: string | null
          validade_dias?: number
        }
        Relationships: []
      }
      form_documentos_gerados: {
        Row: {
          cliente_advbox_id: string | null
          cliente_nome: string | null
          conteudo: string
          created_at: string
          dados: NonNullable<Json>
          drive_file_id: string | null
          drive_folder_id: string | null
          id: string
          resposta_id: string
          salvo_drive_em: string | null
          tipo: string
          titulo: string
          user_email: string | null
          user_id: string | null
          versao: number
        }
        ComputedFields: never
        Insert: {
          cliente_advbox_id?: string | null
          cliente_nome?: string | null
          conteudo: string
          created_at?: string
          dados?: NonNullable<Json>
          drive_file_id?: string | null
          drive_folder_id?: string | null
          id?: string
          resposta_id: string
          salvo_drive_em?: string | null
          tipo: string
          titulo: string
          user_email?: string | null
          user_id?: string | null
          versao?: number
        }
        Update: {
          cliente_advbox_id?: string | null
          cliente_nome?: string | null
          conteudo?: string
          created_at?: string
          dados?: NonNullable<Json>
          drive_file_id?: string | null
          drive_folder_id?: string | null
          id?: string
          resposta_id?: string
          salvo_drive_em?: string | null
          tipo?: string
          titulo?: string
          user_email?: string | null
          user_id?: string | null
          versao?: number
        }
        Relationships: [
          {
            foreignKeyName: "form_documentos_gerados_resposta_id_fkey"
            columns: ["resposta_id"]
            isOneToOne: false
            referencedRelation: "form_respostas"
            referencedColumns: ["id"]
          },
        ]
      }
      form_drive_envios: {
        Row: {
          arquivos: NonNullable<Json>
          cliente_advbox_id: number | null
          cliente_documento: string | null
          cliente_nome: string | null
          created_at: string
          id: string
          pasta_id: string | null
          pasta_nome: string | null
          resposta_id: string
          user_email: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          arquivos?: NonNullable<Json>
          cliente_advbox_id?: number | null
          cliente_documento?: string | null
          cliente_nome?: string | null
          created_at?: string
          id?: string
          pasta_id?: string | null
          pasta_nome?: string | null
          resposta_id: string
          user_email?: string | null
          user_id?: string | null
        }
        Update: {
          arquivos?: NonNullable<Json>
          cliente_advbox_id?: number | null
          cliente_documento?: string | null
          cliente_nome?: string | null
          created_at?: string
          id?: string
          pasta_id?: string | null
          pasta_nome?: string | null
          resposta_id?: string
          user_email?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "form_drive_envios_resposta_id_fkey"
            columns: ["resposta_id"]
            isOneToOne: false
            referencedRelation: "form_respostas"
            referencedColumns: ["id"]
          },
        ]
      }
      form_formularios: {
        Row: {
          area: string
          ativo: boolean
          created_at: string
          created_by: string | null
          descricao: string | null
          expira_em: string | null
          id: string
          is_modelo: boolean
          nome: string
          slug: string
          token_publico: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          area?: string
          ativo?: boolean
          created_at?: string
          created_by?: string | null
          descricao?: string | null
          expira_em?: string | null
          id?: string
          is_modelo?: boolean
          nome: string
          slug: string
          token_publico?: string
          updated_at?: string
        }
        Update: {
          area?: string
          ativo?: boolean
          created_at?: string
          created_by?: string | null
          descricao?: string | null
          expira_em?: string | null
          id?: string
          is_modelo?: boolean
          nome?: string
          slug?: string
          token_publico?: string
          updated_at?: string
        }
        Relationships: []
      }
      form_resposta_arquivos: {
        Row: {
          campo_chave: string | null
          created_at: string
          drive_file_id: string | null
          drive_folder_id: string | null
          enviado_drive_em: string | null
          enviado_drive_por: string | null
          id: string
          mime: string | null
          nome: string
          resposta_id: string
          storage_path: string
          tamanho: number | null
        }
        ComputedFields: never
        Insert: {
          campo_chave?: string | null
          created_at?: string
          drive_file_id?: string | null
          drive_folder_id?: string | null
          enviado_drive_em?: string | null
          enviado_drive_por?: string | null
          id?: string
          mime?: string | null
          nome: string
          resposta_id: string
          storage_path: string
          tamanho?: number | null
        }
        Update: {
          campo_chave?: string | null
          created_at?: string
          drive_file_id?: string | null
          drive_folder_id?: string | null
          enviado_drive_em?: string | null
          enviado_drive_por?: string | null
          id?: string
          mime?: string | null
          nome?: string
          resposta_id?: string
          storage_path?: string
          tamanho?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "form_resposta_arquivos_resposta_id_fkey"
            columns: ["resposta_id"]
            isOneToOne: false
            referencedRelation: "form_respostas"
            referencedColumns: ["id"]
          },
        ]
      }
      form_resposta_eventos: {
        Row: {
          created_at: string
          de_status: string | null
          detalhe: string | null
          id: string
          para_status: string | null
          resposta_id: string
          tipo: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          de_status?: string | null
          detalhe?: string | null
          id?: string
          para_status?: string | null
          resposta_id: string
          tipo: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          de_status?: string | null
          detalhe?: string | null
          id?: string
          para_status?: string | null
          resposta_id?: string
          tipo?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "form_resposta_eventos_resposta_id_fkey"
            columns: ["resposta_id"]
            isOneToOne: false
            referencedRelation: "form_respostas"
            referencedColumns: ["id"]
          },
        ]
      }
      form_respostas: {
        Row: {
          analisado_em: string | null
          analisado_por: string | null
          area: string | null
          assunto: string | null
          cidade: string | null
          consentimento_aceito: boolean
          consentimento_em: string | null
          consentimento_texto: string | null
          cpf: string | null
          created_at: string
          dados: NonNullable<Json>
          formulario_id: string
          id: string
          nome: string | null
          observacoes: string | null
          origem_user_agent: string | null
          status: string
          telefone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          analisado_em?: string | null
          analisado_por?: string | null
          area?: string | null
          assunto?: string | null
          cidade?: string | null
          consentimento_aceito?: boolean
          consentimento_em?: string | null
          consentimento_texto?: string | null
          cpf?: string | null
          created_at?: string
          dados?: NonNullable<Json>
          formulario_id: string
          id?: string
          nome?: string | null
          observacoes?: string | null
          origem_user_agent?: string | null
          status?: string
          telefone?: string | null
          updated_at?: string
        }
        Update: {
          analisado_em?: string | null
          analisado_por?: string | null
          area?: string | null
          assunto?: string | null
          cidade?: string | null
          consentimento_aceito?: boolean
          consentimento_em?: string | null
          consentimento_texto?: string | null
          cpf?: string | null
          created_at?: string
          dados?: NonNullable<Json>
          formulario_id?: string
          id?: string
          nome?: string | null
          observacoes?: string | null
          origem_user_agent?: string | null
          status?: string
          telefone?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "form_respostas_formulario_id_fkey"
            columns: ["formulario_id"]
            isOneToOne: false
            referencedRelation: "form_formularios"
            referencedColumns: ["id"]
          },
        ]
      }
      google_calendar_tokens: {
        Row: {
          access_token: string
          created_at: string | null
          expires_at: string
          id: string
          refresh_token: string
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          access_token: string
          created_at?: string | null
          expires_at: string
          id?: string
          refresh_token: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          access_token?: string
          created_at?: string | null
          expires_at?: string
          id?: string
          refresh_token?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      google_drive_tokens: {
        Row: {
          access_token: string
          created_at: string
          expires_at: string
          id: string
          refresh_token: string
          scope: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          access_token: string
          created_at?: string
          expires_at: string
          id?: string
          refresh_token: string
          scope?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          access_token?: string
          created_at?: string
          expires_at?: string
          id?: string
          refresh_token?: string
          scope?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      humanizador_historico: {
        Row: {
          created_at: string
          id: string
          modelo: string | null
          nivel_alteracao: string | null
          tamanho: string | null
          texto_humanizado: string
          texto_original: string
          tipo_texto: string | null
          tom: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          modelo?: string | null
          nivel_alteracao?: string | null
          tamanho?: string | null
          texto_humanizado: string
          texto_original: string
          tipo_texto?: string | null
          tom?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          modelo?: string | null
          nivel_alteracao?: string | null
          tamanho?: string | null
          texto_humanizado?: string
          texto_original?: string
          tipo_texto?: string | null
          tom?: string | null
          user_id?: string
        }
        Relationships: []
      }
      implantacao_beneficios: {
        Row: {
          acoes_realizar: string | null
          cpf_cliente: string
          created_at: string
          created_by: string
          data_decisao: string | null
          data_implantacao: string | null
          data_nascimento: string | null
          id: string
          nome_cliente: string
          numero_beneficio: string | null
          numero_processo: string
          orgao_responsavel: string | null
          prazo_cumprimento: string | null
          prioridade: string
          responsavel_interno: string | null
          situacao_implantacao: string
          status_processo: string
          tipo_acao: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          acoes_realizar?: string | null
          cpf_cliente: string
          created_at?: string
          created_by: string
          data_decisao?: string | null
          data_implantacao?: string | null
          data_nascimento?: string | null
          id?: string
          nome_cliente: string
          numero_beneficio?: string | null
          numero_processo: string
          orgao_responsavel?: string | null
          prazo_cumprimento?: string | null
          prioridade?: string
          responsavel_interno?: string | null
          situacao_implantacao?: string
          status_processo?: string
          tipo_acao?: string
          updated_at?: string
        }
        Update: {
          acoes_realizar?: string | null
          cpf_cliente?: string
          created_at?: string
          created_by?: string
          data_decisao?: string | null
          data_implantacao?: string | null
          data_nascimento?: string | null
          id?: string
          nome_cliente?: string
          numero_beneficio?: string | null
          numero_processo?: string
          orgao_responsavel?: string | null
          prazo_cumprimento?: string | null
          prioridade?: string
          responsavel_interno?: string | null
          situacao_implantacao?: string
          status_processo?: string
          tipo_acao?: string
          updated_at?: string
        }
        Relationships: []
      }
      implantacao_observacoes: {
        Row: {
          created_at: string
          created_by: string
          id: string
          implantacao_id: string
          texto: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          id?: string
          implantacao_id: string
          texto: string
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          implantacao_id?: string
          texto?: string
        }
        Relationships: [
          {
            foreignKeyName: "implantacao_observacoes_implantacao_id_fkey"
            columns: ["implantacao_id"]
            isOneToOne: false
            referencedRelation: "implantacao_beneficios"
            referencedColumns: ["id"]
          },
        ]
      }
      inss_admin_pedidos: {
        Row: {
          ativo: boolean
          created_at: string
          id: string
          nome: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          created_at?: string
          id?: string
          nome: string
        }
        Update: {
          ativo?: boolean
          created_at?: string
          id?: string
          nome?: string
        }
        Relationships: []
      }
      inss_admin_status: {
        Row: {
          ativo: boolean
          created_at: string
          id: string
          nome: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          created_at?: string
          id?: string
          nome: string
        }
        Update: {
          ativo?: boolean
          created_at?: string
          id?: string
          nome?: string
        }
        Relationships: []
      }
      inss_administrativo: {
        Row: {
          cliente: string
          cpf: string
          created_at: string
          id: string
          numero_protocolo: string
          observacoes: string | null
          pedido: string
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cliente: string
          cpf: string
          created_at?: string
          id?: string
          numero_protocolo: string
          observacoes?: string | null
          pedido: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          cliente?: string
          cpf?: string
          created_at?: string
          id?: string
          numero_protocolo?: string
          observacoes?: string | null
          pedido?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      inss_alerta_config: {
        Row: {
          dia_envio: string
          envio_ativo: boolean
          id: string
          mensagem_automatica: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          dia_envio?: string
          envio_ativo?: boolean
          id?: string
          mensagem_automatica?: string
          updated_at?: string
        }
        Update: {
          dia_envio?: string
          envio_ativo?: boolean
          id?: string
          mensagem_automatica?: string
          updated_at?: string
        }
        Relationships: []
      }
      inss_alerta_destinatarios: {
        Row: {
          ativo: boolean
          created_at: string
          id: string
          nome: string
          telefone: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          created_at?: string
          id?: string
          nome: string
          telefone: string
        }
        Update: {
          ativo?: boolean
          created_at?: string
          id?: string
          nome?: string
          telefone?: string
        }
        Relationships: []
      }
      inss_judicial_documentos: {
        Row: {
          categoria: string
          created_at: string
          created_by: string | null
          id: string
          link: string | null
          nome: string
          processo_id: string
          storage_path: string | null
        }
        ComputedFields: never
        Insert: {
          categoria: string
          created_at?: string
          created_by?: string | null
          id?: string
          link?: string | null
          nome: string
          processo_id: string
          storage_path?: string | null
        }
        Update: {
          categoria?: string
          created_at?: string
          created_by?: string | null
          id?: string
          link?: string | null
          nome?: string
          processo_id?: string
          storage_path?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "inss_judicial_documentos_processo_id_fkey"
            columns: ["processo_id"]
            isOneToOne: false
            referencedRelation: "inss_judicial_processos"
            referencedColumns: ["id"]
          },
        ]
      }
      inss_judicial_movimentacoes: {
        Row: {
          created_at: string
          created_by: string | null
          data: string
          descricao: string | null
          documento: string | null
          id: string
          origem: string
          processo_id: string
          responsavel: string | null
          tipo: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          data?: string
          descricao?: string | null
          documento?: string | null
          id?: string
          origem?: string
          processo_id: string
          responsavel?: string | null
          tipo: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          data?: string
          descricao?: string | null
          documento?: string | null
          id?: string
          origem?: string
          processo_id?: string
          responsavel?: string | null
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "inss_judicial_movimentacoes_processo_id_fkey"
            columns: ["processo_id"]
            isOneToOne: false
            referencedRelation: "inss_judicial_processos"
            referencedColumns: ["id"]
          },
        ]
      }
      inss_judicial_prazos: {
        Row: {
          created_at: string
          created_by: string | null
          data_ciencia: string | null
          data_final: string
          data_intimacao: string | null
          dias: number | null
          dias_uteis: boolean
          id: string
          processo_id: string
          providencia: string | null
          responsavel: string | null
          status: string
          tipo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          data_ciencia?: string | null
          data_final: string
          data_intimacao?: string | null
          dias?: number | null
          dias_uteis?: boolean
          id?: string
          processo_id: string
          providencia?: string | null
          responsavel?: string | null
          status?: string
          tipo: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          data_ciencia?: string | null
          data_final?: string
          data_intimacao?: string | null
          dias?: number | null
          dias_uteis?: boolean
          id?: string
          processo_id?: string
          providencia?: string | null
          responsavel?: string | null
          status?: string
          tipo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "inss_judicial_prazos_processo_id_fkey"
            columns: ["processo_id"]
            isOneToOne: false
            referencedRelation: "inss_judicial_processos"
            referencedColumns: ["id"]
          },
        ]
      }
      inss_judicial_processos: {
        Row: {
          arquivado: boolean
          audiencias: NonNullable<Json>
          cliente_advbox_id: number | null
          cliente_nome: string
          comarca: string | null
          cpf: string | null
          created_at: string
          created_by: string | null
          cumprimento: NonNullable<Json>
          data_ajuizamento: string | null
          data_indeferimento: string | null
          data_nascimento: string | null
          data_requerimento_adm: string | null
          decisao: NonNullable<Json>
          der: string | null
          dib: string | null
          dip: string | null
          endereco: string | null
          fase: string
          id: string
          implantacao: NonNullable<Json>
          justica_gratuita: boolean | null
          magistrado: string | null
          motivo_indeferimento: string | null
          nb: string | null
          numero_processo: string
          pericias: NonNullable<Json>
          recursos: NonNullable<Json>
          responsavel: string | null
          rmi: number | null
          rpv: NonNullable<Json>
          segredo_justica: boolean | null
          sistema: string | null
          telefone: string | null
          tipo_beneficio: string | null
          tribunal: string | null
          ultima_analise_ia: string | null
          updated_at: string
          valor_causa: number | null
          vara: string | null
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          arquivado?: boolean
          audiencias?: NonNullable<Json>
          cliente_advbox_id?: number | null
          cliente_nome: string
          comarca?: string | null
          cpf?: string | null
          created_at?: string
          created_by?: string | null
          cumprimento?: NonNullable<Json>
          data_ajuizamento?: string | null
          data_indeferimento?: string | null
          data_nascimento?: string | null
          data_requerimento_adm?: string | null
          decisao?: NonNullable<Json>
          der?: string | null
          dib?: string | null
          dip?: string | null
          endereco?: string | null
          fase?: string
          id?: string
          implantacao?: NonNullable<Json>
          justica_gratuita?: boolean | null
          magistrado?: string | null
          motivo_indeferimento?: string | null
          nb?: string | null
          numero_processo: string
          pericias?: NonNullable<Json>
          recursos?: NonNullable<Json>
          responsavel?: string | null
          rmi?: number | null
          rpv?: NonNullable<Json>
          segredo_justica?: boolean | null
          sistema?: string | null
          telefone?: string | null
          tipo_beneficio?: string | null
          tribunal?: string | null
          ultima_analise_ia?: string | null
          updated_at?: string
          valor_causa?: number | null
          vara?: string | null
          whatsapp?: string | null
        }
        Update: {
          arquivado?: boolean
          audiencias?: NonNullable<Json>
          cliente_advbox_id?: number | null
          cliente_nome?: string
          comarca?: string | null
          cpf?: string | null
          created_at?: string
          created_by?: string | null
          cumprimento?: NonNullable<Json>
          data_ajuizamento?: string | null
          data_indeferimento?: string | null
          data_nascimento?: string | null
          data_requerimento_adm?: string | null
          decisao?: NonNullable<Json>
          der?: string | null
          dib?: string | null
          dip?: string | null
          endereco?: string | null
          fase?: string
          id?: string
          implantacao?: NonNullable<Json>
          justica_gratuita?: boolean | null
          magistrado?: string | null
          motivo_indeferimento?: string | null
          nb?: string | null
          numero_processo?: string
          pericias?: NonNullable<Json>
          recursos?: NonNullable<Json>
          responsavel?: string | null
          rmi?: number | null
          rpv?: NonNullable<Json>
          segredo_justica?: boolean | null
          sistema?: string | null
          telefone?: string | null
          tipo_beneficio?: string | null
          tribunal?: string | null
          ultima_analise_ia?: string | null
          updated_at?: string
          valor_causa?: number | null
          vara?: string | null
          whatsapp?: string | null
        }
        Relationships: []
      }
      integracao_logs: {
        Row: {
          created_at: string
          detalhes: Json | null
          id: string
          integracao_id: string
          mensagem: string
          tipo: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          detalhes?: Json | null
          id?: string
          integracao_id: string
          mensagem: string
          tipo?: string
        }
        Update: {
          created_at?: string
          detalhes?: Json | null
          id?: string
          integracao_id?: string
          mensagem?: string
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "integracao_logs_integracao_id_fkey"
            columns: ["integracao_id"]
            isOneToOne: false
            referencedRelation: "integracoes"
            referencedColumns: ["id"]
          },
        ]
      }
      integracoes: {
        Row: {
          config: Json | null
          created_at: string
          created_by: string
          descricao: string | null
          erro_mensagem: string | null
          id: string
          nome: string
          status: string
          tipo: string
          ultima_sincronizacao: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          config?: Json | null
          created_at?: string
          created_by: string
          descricao?: string | null
          erro_mensagem?: string | null
          id?: string
          nome: string
          status?: string
          tipo?: string
          ultima_sincronizacao?: string | null
          updated_at?: string
        }
        Update: {
          config?: Json | null
          created_at?: string
          created_by?: string
          descricao?: string | null
          erro_mensagem?: string | null
          id?: string
          nome?: string
          status?: string
          tipo?: string
          ultima_sincronizacao?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      internal_message_templates: {
        Row: {
          content: string
          created_at: string
          id: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      internal_settings: {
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
        Relationships: []
      }
      intranet_agent_conversations: {
        Row: {
          agent_id: string
          archived: boolean
          created_at: string
          id: string
          pinned: boolean
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          agent_id: string
          archived?: boolean
          created_at?: string
          id?: string
          pinned?: boolean
          title?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          agent_id?: string
          archived?: boolean
          created_at?: string
          id?: string
          pinned?: boolean
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "intranet_agent_conversations_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "intranet_agents"
            referencedColumns: ["id"]
          },
        ]
      }
      intranet_agent_messages: {
        Row: {
          attachments: Json | null
          content: string
          conversation_id: string
          created_at: string
          docai_sources: Json | null
          id: string
          role: string
          sources: Json | null
        }
        ComputedFields: never
        Insert: {
          attachments?: Json | null
          content: string
          conversation_id: string
          created_at?: string
          docai_sources?: Json | null
          id?: string
          role: string
          sources?: Json | null
        }
        Update: {
          attachments?: Json | null
          content?: string
          conversation_id?: string
          created_at?: string
          docai_sources?: Json | null
          id?: string
          role?: string
          sources?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "intranet_agent_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "intranet_agent_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      intranet_agents: {
        Row: {
          avatar_url: string | null
          category: string | null
          color: string | null
          created_at: string
          description: string | null
          icon: string | null
          id: string
          is_active: boolean
          is_public: boolean
          max_tokens: number
          model: string
          modelo_peticao_nome: string | null
          modelo_peticao_url: string | null
          name: string
          owner_id: string | null
          peticao_exibir_titulo: boolean
          peticao_timbre_path: string | null
          peticao_titulo: string | null
          provider: string | null
          system_prompt: string
          tags: string[]
          temperature: number | null
          updated_at: string
          usar_papel_timbrado: boolean
          visibility: string
          web_search_enabled: boolean
          web_search_max_uses: number
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          category?: string | null
          color?: string | null
          created_at?: string
          description?: string | null
          icon?: string | null
          id?: string
          is_active?: boolean
          is_public?: boolean
          max_tokens?: number
          model?: string
          modelo_peticao_nome?: string | null
          modelo_peticao_url?: string | null
          name: string
          owner_id?: string | null
          peticao_exibir_titulo?: boolean
          peticao_timbre_path?: string | null
          peticao_titulo?: string | null
          provider?: string | null
          system_prompt: string
          tags?: string[]
          temperature?: number | null
          updated_at?: string
          usar_papel_timbrado?: boolean
          visibility?: string
          web_search_enabled?: boolean
          web_search_max_uses?: number
        }
        Update: {
          avatar_url?: string | null
          category?: string | null
          color?: string | null
          created_at?: string
          description?: string | null
          icon?: string | null
          id?: string
          is_active?: boolean
          is_public?: boolean
          max_tokens?: number
          model?: string
          modelo_peticao_nome?: string | null
          modelo_peticao_url?: string | null
          name?: string
          owner_id?: string | null
          peticao_exibir_titulo?: boolean
          peticao_timbre_path?: string | null
          peticao_titulo?: string | null
          provider?: string | null
          system_prompt?: string
          tags?: string[]
          temperature?: number | null
          updated_at?: string
          usar_papel_timbrado?: boolean
          visibility?: string
          web_search_enabled?: boolean
          web_search_max_uses?: number
        }
        Relationships: []
      }
      lgpd_anonimizacoes: {
        Row: {
          admin_user_id: string
          created_at: string
          dados_anonimizados: string[]
          id: string
          justificativa: string | null
          target_user_id: string
        }
        ComputedFields: never
        Insert: {
          admin_user_id: string
          created_at?: string
          dados_anonimizados?: string[]
          id?: string
          justificativa?: string | null
          target_user_id: string
        }
        Update: {
          admin_user_id?: string
          created_at?: string
          dados_anonimizados?: string[]
          id?: string
          justificativa?: string | null
          target_user_id?: string
        }
        Relationships: []
      }
      lgpd_consentimentos: {
        Row: {
          concedido_em: string
          created_at: string
          id: string
          justificativa_revogacao: string | null
          revogado_em: string | null
          revogado_por: string | null
          status: string
          tipo: string
          updated_at: string
          user_id: string
          versao: string
        }
        ComputedFields: never
        Insert: {
          concedido_em?: string
          created_at?: string
          id?: string
          justificativa_revogacao?: string | null
          revogado_em?: string | null
          revogado_por?: string | null
          status?: string
          tipo: string
          updated_at?: string
          user_id: string
          versao?: string
        }
        Update: {
          concedido_em?: string
          created_at?: string
          id?: string
          justificativa_revogacao?: string | null
          revogado_em?: string | null
          revogado_por?: string | null
          status?: string
          tipo?: string
          updated_at?: string
          user_id?: string
          versao?: string
        }
        Relationships: []
      }
      mcp_audit_logs: {
        Row: {
          client_id: string | null
          created_at: string
          id: string
          outcome: string
          tool: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          client_id?: string | null
          created_at?: string
          id?: string
          outcome: string
          tool: string
          user_id: string
        }
        Update: {
          client_id?: string | null
          created_at?: string
          id?: string
          outcome?: string
          tool?: string
          user_id?: string
        }
        Relationships: []
      }
      mcp_operation_requests: {
        Row: {
          created_at: string
          decided_at: string | null
          decided_by: string | null
          expires_at: string
          id: string
          oauth_client_id: string
          operation: string
          payload: NonNullable<Json>
          request_key: string
          requested_by: string
          result: Json | null
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          expires_at?: string
          id?: string
          oauth_client_id: string
          operation: string
          payload: NonNullable<Json>
          request_key: string
          requested_by: string
          result?: Json | null
          status?: string
        }
        Update: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          expires_at?: string
          id?: string
          oauth_client_id?: string
          operation?: string
          payload?: NonNullable<Json>
          request_key?: string
          requested_by?: string
          result?: Json | null
          status?: string
        }
        Relationships: []
      }
      message_deliveries: {
        Row: {
          delivered_at: string
          message_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          delivered_at?: string
          message_id: string
          user_id: string
        }
        Update: {
          delivered_at?: string
          message_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_deliveries_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
        ]
      }
      message_favorites: {
        Row: {
          created_at: string
          id: string
          message_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          message_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          message_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_favorites_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
        ]
      }
      message_templates: {
        Row: {
          category: string
          content: string | null
          created_at: string
          file_name: string | null
          file_type: string
          file_url: string | null
          id: string
          name: string
          template_type: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          content?: string | null
          created_at?: string
          file_name?: string | null
          file_type?: string
          file_url?: string | null
          id?: string
          name: string
          template_type?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          category?: string
          content?: string | null
          created_at?: string
          file_name?: string | null
          file_type?: string
          file_url?: string | null
          id?: string
          name?: string
          template_type?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      messages: {
        Row: {
          content: string
          conversation_id: string
          created_at: string
          id: string
          is_edited: boolean
          reply_to_id: string | null
          sender_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          content: string
          conversation_id: string
          created_at?: string
          id?: string
          is_edited?: boolean
          reply_to_id?: string | null
          sender_id: string
          updated_at?: string
        }
        Update: {
          content?: string
          conversation_id?: string
          created_at?: string
          id?: string
          is_edited?: boolean
          reply_to_id?: string | null
          sender_id?: string
          updated_at?: string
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
            foreignKeyName: "messages_reply_to_id_fkey"
            columns: ["reply_to_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
        ]
      }
      mural_comentarios: {
        Row: {
          autor_id: string
          conteudo: string
          created_at: string
          id: string
          post_id: string
        }
        ComputedFields: never
        Insert: {
          autor_id: string
          conteudo: string
          created_at?: string
          id?: string
          post_id: string
        }
        Update: {
          autor_id?: string
          conteudo?: string
          created_at?: string
          id?: string
          post_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "mural_comentarios_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "mural_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      mural_posts: {
        Row: {
          autor_id: string
          conteudo_md: string
          created_at: string
          id: string
          pinned: boolean
          prioridade: string
          titulo: string
          updated_at: string
          visibilidade: string
        }
        ComputedFields: never
        Insert: {
          autor_id: string
          conteudo_md?: string
          created_at?: string
          id?: string
          pinned?: boolean
          prioridade?: string
          titulo: string
          updated_at?: string
          visibilidade?: string
        }
        Update: {
          autor_id?: string
          conteudo_md?: string
          created_at?: string
          id?: string
          pinned?: boolean
          prioridade?: string
          titulo?: string
          updated_at?: string
          visibilidade?: string
        }
        Relationships: []
      }
      negociacoes: {
        Row: {
          conta_id: string
          created_at: string
          created_by: string
          desconto_percentual: number | null
          id: string
          observacoes: string | null
          parcelas: number
          status: string
          updated_at: string
          valor_proposta: number
        }
        ComputedFields: never
        Insert: {
          conta_id: string
          created_at?: string
          created_by: string
          desconto_percentual?: number | null
          id?: string
          observacoes?: string | null
          parcelas?: number
          status?: string
          updated_at?: string
          valor_proposta: number
        }
        Update: {
          conta_id?: string
          created_at?: string
          created_by?: string
          desconto_percentual?: number | null
          id?: string
          observacoes?: string | null
          parcelas?: number
          status?: string
          updated_at?: string
          valor_proposta?: number
        }
        Relationships: [
          {
            foreignKeyName: "negociacoes_conta_id_fkey"
            columns: ["conta_id"]
            isOneToOne: false
            referencedRelation: "contas_financeiras"
            referencedColumns: ["id"]
          },
        ]
      }
      notificacoes_tarefas: {
        Row: {
          chave: string
          colaborador_id: string | null
          criado_em: string
          criado_por: string | null
          data_ref: string | null
          destino: string | null
          enviado_em: string | null
          erro: string | null
          id: string
          mensagem: string
          modo_teste: boolean
          status_envio: string
          tarefa_id: string | null
          tarefa_ids: string[]
          tipo: string
        }
        ComputedFields: never
        Insert: {
          chave: string
          colaborador_id?: string | null
          criado_em?: string
          criado_por?: string | null
          data_ref?: string | null
          destino?: string | null
          enviado_em?: string | null
          erro?: string | null
          id?: string
          mensagem?: string
          modo_teste?: boolean
          status_envio?: string
          tarefa_id?: string | null
          tarefa_ids?: string[]
          tipo: string
        }
        Update: {
          chave?: string
          colaborador_id?: string | null
          criado_em?: string
          criado_por?: string | null
          data_ref?: string | null
          destino?: string | null
          enviado_em?: string | null
          erro?: string | null
          id?: string
          mensagem?: string
          modo_teste?: boolean
          status_envio?: string
          tarefa_id?: string | null
          tarefa_ids?: string[]
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "notificacoes_tarefas_colaborador_id_fkey"
            columns: ["colaborador_id"]
            isOneToOne: false
            referencedRelation: "colaboradores_advbox"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notificacoes_tarefas_tarefa_id_fkey"
            columns: ["tarefa_id"]
            isOneToOne: false
            referencedRelation: "advbox_tarefas_cache"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notificacoes_tarefas_tarefa_id_fkey"
            columns: ["tarefa_id"]
            isOneToOne: false
            referencedRelation: "tarefas_v"
            referencedColumns: ["id"]
          },
        ]
      }
      notificacoes_tarefas_novas: {
        Row: {
          colaborador_id: string
          criado_em: string
          notificacao_id: string | null
          tarefa_id: string
        }
        ComputedFields: never
        Insert: {
          colaborador_id: string
          criado_em?: string
          notificacao_id?: string | null
          tarefa_id: string
        }
        Update: {
          colaborador_id?: string
          criado_em?: string
          notificacao_id?: string | null
          tarefa_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notificacoes_tarefas_novas_colaborador_id_fkey"
            columns: ["colaborador_id"]
            isOneToOne: false
            referencedRelation: "colaboradores_advbox"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notificacoes_tarefas_novas_notificacao_id_fkey"
            columns: ["notificacao_id"]
            isOneToOne: false
            referencedRelation: "notificacoes_tarefas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notificacoes_tarefas_novas_tarefa_id_fkey"
            columns: ["tarefa_id"]
            isOneToOne: false
            referencedRelation: "advbox_tarefas_cache"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notificacoes_tarefas_novas_tarefa_id_fkey"
            columns: ["tarefa_id"]
            isOneToOne: false
            referencedRelation: "tarefas_v"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          id: string
          is_read: boolean
          link: string | null
          metadata: Json | null
          title: string
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          id?: string
          is_read?: boolean
          link?: string | null
          metadata?: Json | null
          title: string
          type: string
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          id?: string
          is_read?: boolean
          link?: string | null
          metadata?: Json | null
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: []
      }
      ob_atribuicoes: {
        Row: {
          atribuido_por: string | null
          created_at: string
          id: string
          trilha_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          atribuido_por?: string | null
          created_at?: string
          id?: string
          trilha_id: string
          user_id: string
        }
        Update: {
          atribuido_por?: string | null
          created_at?: string
          id?: string
          trilha_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ob_atribuicoes_trilha_id_fkey"
            columns: ["trilha_id"]
            isOneToOne: false
            referencedRelation: "ob_trilhas"
            referencedColumns: ["id"]
          },
        ]
      }
      ob_aula_blocos: {
        Row: {
          aula_id: string
          conteudo: string | null
          created_at: string
          id: string
          itens: NonNullable<Json>
          ordem: number
          status: string
          tipo: string
          titulo: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          aula_id: string
          conteudo?: string | null
          created_at?: string
          id?: string
          itens?: NonNullable<Json>
          ordem?: number
          status?: string
          tipo: string
          titulo?: string | null
          updated_at?: string
        }
        Update: {
          aula_id?: string
          conteudo?: string | null
          created_at?: string
          id?: string
          itens?: NonNullable<Json>
          ordem?: number
          status?: string
          tipo?: string
          titulo?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ob_aula_blocos_aula_id_fkey"
            columns: ["aula_id"]
            isOneToOne: false
            referencedRelation: "ob_aulas"
            referencedColumns: ["id"]
          },
        ]
      }
      ob_aulas: {
        Row: {
          created_at: string
          fluxo_anterior_label: string | null
          fluxo_anterior_slug: string | null
          fluxo_proxima_label: string | null
          fluxo_proxima_slug: string | null
          id: string
          modulo_id: string
          ordem: number
          pendencias: string | null
          publicado: boolean
          resumo: string | null
          slug: string
          status: string
          titulo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          fluxo_anterior_label?: string | null
          fluxo_anterior_slug?: string | null
          fluxo_proxima_label?: string | null
          fluxo_proxima_slug?: string | null
          id?: string
          modulo_id: string
          ordem?: number
          pendencias?: string | null
          publicado?: boolean
          resumo?: string | null
          slug: string
          status?: string
          titulo: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          fluxo_anterior_label?: string | null
          fluxo_anterior_slug?: string | null
          fluxo_proxima_label?: string | null
          fluxo_proxima_slug?: string | null
          id?: string
          modulo_id?: string
          ordem?: number
          pendencias?: string | null
          publicado?: boolean
          resumo?: string | null
          slug?: string
          status?: string
          titulo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ob_aulas_modulo_id_fkey"
            columns: ["modulo_id"]
            isOneToOne: false
            referencedRelation: "ob_modulos"
            referencedColumns: ["id"]
          },
        ]
      }
      ob_decisoes: {
        Row: {
          aula_id: string | null
          caminhos: NonNullable<Json>
          created_at: string
          id: string
          ordem: number
          pendencias: string | null
          pergunta: string
          setor_id: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          aula_id?: string | null
          caminhos?: NonNullable<Json>
          created_at?: string
          id?: string
          ordem?: number
          pendencias?: string | null
          pergunta: string
          setor_id?: string | null
          status?: string
        }
        Update: {
          aula_id?: string | null
          caminhos?: NonNullable<Json>
          created_at?: string
          id?: string
          ordem?: number
          pendencias?: string | null
          pergunta?: string
          setor_id?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "ob_decisoes_aula_id_fkey"
            columns: ["aula_id"]
            isOneToOne: false
            referencedRelation: "ob_aulas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ob_decisoes_setor_id_fkey"
            columns: ["setor_id"]
            isOneToOne: false
            referencedRelation: "ob_setores"
            referencedColumns: ["id"]
          },
        ]
      }
      ob_exercicios: {
        Row: {
          aula_id: string
          correta: number
          created_at: string
          enunciado: string
          explicacao: string | null
          id: string
          opcoes: NonNullable<Json>
          ordem: number
        }
        ComputedFields: never
        Insert: {
          aula_id: string
          correta?: number
          created_at?: string
          enunciado: string
          explicacao?: string | null
          id?: string
          opcoes?: NonNullable<Json>
          ordem?: number
        }
        Update: {
          aula_id?: string
          correta?: number
          created_at?: string
          enunciado?: string
          explicacao?: string | null
          id?: string
          opcoes?: NonNullable<Json>
          ordem?: number
        }
        Relationships: [
          {
            foreignKeyName: "ob_exercicios_aula_id_fkey"
            columns: ["aula_id"]
            isOneToOne: false
            referencedRelation: "ob_aulas"
            referencedColumns: ["id"]
          },
        ]
      }
      ob_modulos: {
        Row: {
          created_at: string
          descricao: string | null
          id: string
          ordem: number
          pendencias: string | null
          publicado: boolean
          setor_id: string | null
          slug: string
          status: string
          titulo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          descricao?: string | null
          id?: string
          ordem?: number
          pendencias?: string | null
          publicado?: boolean
          setor_id?: string | null
          slug: string
          status?: string
          titulo: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          descricao?: string | null
          id?: string
          ordem?: number
          pendencias?: string | null
          publicado?: boolean
          setor_id?: string | null
          slug?: string
          status?: string
          titulo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ob_modulos_setor_id_fkey"
            columns: ["setor_id"]
            isOneToOne: false
            referencedRelation: "ob_setores"
            referencedColumns: ["id"]
          },
        ]
      }
      ob_passagens: {
        Row: {
          created_at: string
          de_setor: string
          entrega: string
          id: string
          ordem: number
          para_setor: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          de_setor: string
          entrega: string
          id?: string
          ordem?: number
          para_setor: string
        }
        Update: {
          created_at?: string
          de_setor?: string
          entrega?: string
          id?: string
          ordem?: number
          para_setor?: string
        }
        Relationships: []
      }
      ob_progresso: {
        Row: {
          aula_id: string
          checklist: NonNullable<Json>
          concluida: boolean
          concluida_em: string
          id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          aula_id: string
          checklist?: NonNullable<Json>
          concluida?: boolean
          concluida_em?: string
          id?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          aula_id?: string
          checklist?: NonNullable<Json>
          concluida?: boolean
          concluida_em?: string
          id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ob_progresso_aula_id_fkey"
            columns: ["aula_id"]
            isOneToOne: false
            referencedRelation: "ob_aulas"
            referencedColumns: ["id"]
          },
        ]
      }
      ob_quiz_perguntas: {
        Row: {
          correta: number
          created_at: string
          explicacao: string | null
          id: string
          modulo_id: string
          opcoes: NonNullable<Json>
          ordem: number
          pergunta: string
        }
        ComputedFields: never
        Insert: {
          correta?: number
          created_at?: string
          explicacao?: string | null
          id?: string
          modulo_id: string
          opcoes?: NonNullable<Json>
          ordem?: number
          pergunta: string
        }
        Update: {
          correta?: number
          created_at?: string
          explicacao?: string | null
          id?: string
          modulo_id?: string
          opcoes?: NonNullable<Json>
          ordem?: number
          pergunta?: string
        }
        Relationships: [
          {
            foreignKeyName: "ob_quiz_perguntas_modulo_id_fkey"
            columns: ["modulo_id"]
            isOneToOne: false
            referencedRelation: "ob_modulos"
            referencedColumns: ["id"]
          },
        ]
      }
      ob_quiz_tentativas: {
        Row: {
          aprovado: boolean
          created_at: string
          id: string
          modulo_id: string
          nota: number
          respostas: NonNullable<Json>
          user_id: string
        }
        ComputedFields: never
        Insert: {
          aprovado?: boolean
          created_at?: string
          id?: string
          modulo_id: string
          nota?: number
          respostas?: NonNullable<Json>
          user_id: string
        }
        Update: {
          aprovado?: boolean
          created_at?: string
          id?: string
          modulo_id?: string
          nota?: number
          respostas?: NonNullable<Json>
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ob_quiz_tentativas_modulo_id_fkey"
            columns: ["modulo_id"]
            isOneToOne: false
            referencedRelation: "ob_modulos"
            referencedColumns: ["id"]
          },
        ]
      }
      ob_setores: {
        Row: {
          cor_hex: string
          created_at: string
          descricao: string | null
          id: string
          nome: string
          ordem: number
          pendencias: string | null
          sistemas: string[]
          slug: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cor_hex?: string
          created_at?: string
          descricao?: string | null
          id?: string
          nome: string
          ordem?: number
          pendencias?: string | null
          sistemas?: string[]
          slug: string
          status?: string
          updated_at?: string
        }
        Update: {
          cor_hex?: string
          created_at?: string
          descricao?: string | null
          id?: string
          nome?: string
          ordem?: number
          pendencias?: string | null
          sistemas?: string[]
          slug?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      ob_trilha_modulos: {
        Row: {
          id: string
          modulo_id: string
          ordem: number
          trilha_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          modulo_id: string
          ordem?: number
          trilha_id: string
        }
        Update: {
          id?: string
          modulo_id?: string
          ordem?: number
          trilha_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ob_trilha_modulos_modulo_id_fkey"
            columns: ["modulo_id"]
            isOneToOne: false
            referencedRelation: "ob_modulos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ob_trilha_modulos_trilha_id_fkey"
            columns: ["trilha_id"]
            isOneToOne: false
            referencedRelation: "ob_trilhas"
            referencedColumns: ["id"]
          },
        ]
      }
      ob_trilhas: {
        Row: {
          cargo: string | null
          created_at: string
          descricao: string | null
          id: string
          nome: string
          nucleo_comum: boolean
          ordem: number
          slug: string
          status: string
        }
        ComputedFields: never
        Insert: {
          cargo?: string | null
          created_at?: string
          descricao?: string | null
          id?: string
          nome: string
          nucleo_comum?: boolean
          ordem?: number
          slug: string
          status?: string
        }
        Update: {
          cargo?: string | null
          created_at?: string
          descricao?: string | null
          id?: string
          nome?: string
          nucleo_comum?: boolean
          ordem?: number
          slug?: string
          status?: string
        }
        Relationships: []
      }
      okr_key_results: {
        Row: {
          created_at: string
          descricao: string
          id: string
          meta: number
          okr_id: string
          progresso_atual: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          descricao: string
          id?: string
          meta?: number
          okr_id: string
          progresso_atual?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          descricao?: string
          id?: string
          meta?: number
          okr_id?: string
          progresso_atual?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "okr_key_results_okr_id_fkey"
            columns: ["okr_id"]
            isOneToOne: false
            referencedRelation: "okrs"
            referencedColumns: ["id"]
          },
        ]
      }
      okrs: {
        Row: {
          created_at: string
          created_by: string
          data_fim: string | null
          data_inicio: string | null
          id: string
          objetivo: string
          periodo: string
          responsavel_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          data_fim?: string | null
          data_inicio?: string | null
          id?: string
          objetivo: string
          periodo?: string
          responsavel_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          data_fim?: string | null
          data_inicio?: string | null
          id?: string
          objetivo?: string
          periodo?: string
          responsavel_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      parceiros_avaliacoes: {
        Row: {
          aspectos_a_melhorar: string | null
          aspectos_positivos: string | null
          avaliador_id: string
          created_at: string
          data_avaliacao: string
          id: string
          observacoes: string | null
          parceiro_id: string
          pontuacao_geral: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          aspectos_a_melhorar?: string | null
          aspectos_positivos?: string | null
          avaliador_id: string
          created_at?: string
          data_avaliacao?: string
          id?: string
          observacoes?: string | null
          parceiro_id: string
          pontuacao_geral: number
          updated_at?: string
        }
        Update: {
          aspectos_a_melhorar?: string | null
          aspectos_positivos?: string | null
          avaliador_id?: string
          created_at?: string
          data_avaliacao?: string
          id?: string
          observacoes?: string | null
          parceiro_id?: string
          pontuacao_geral?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "parceiros_avaliacoes_parceiro_id_fkey"
            columns: ["parceiro_id"]
            isOneToOne: false
            referencedRelation: "parceiros_fornecedores"
            referencedColumns: ["id"]
          },
        ]
      }
      parceiros_fornecedores: {
        Row: {
          ativo: boolean
          cnpj: string | null
          contato_principal: string | null
          created_at: string
          created_by: string
          email_contato: string | null
          endereco: string | null
          id: string
          nome_empresa: string
          servicos_produtos: string | null
          telefone_contato: string | null
          tipo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          cnpj?: string | null
          contato_principal?: string | null
          created_at?: string
          created_by: string
          email_contato?: string | null
          endereco?: string | null
          id?: string
          nome_empresa: string
          servicos_produtos?: string | null
          telefone_contato?: string | null
          tipo?: string
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          cnpj?: string | null
          contato_principal?: string | null
          created_at?: string
          created_by?: string
          email_contato?: string | null
          endereco?: string | null
          id?: string
          nome_empresa?: string
          servicos_produtos?: string | null
          telefone_contato?: string | null
          tipo?: string
          updated_at?: string
        }
        Relationships: []
      }
      parceiros_pagamentos: {
        Row: {
          created_at: string
          created_by: string
          data_pagamento: string | null
          data_vencimento: string
          descricao: string
          id: string
          observacoes: string | null
          parceiro_id: string
          status: string
          updated_at: string
          valor: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          data_pagamento?: string | null
          data_vencimento: string
          descricao: string
          id?: string
          observacoes?: string | null
          parceiro_id: string
          status?: string
          updated_at?: string
          valor?: number
        }
        Update: {
          created_at?: string
          created_by?: string
          data_pagamento?: string | null
          data_vencimento?: string
          descricao?: string
          id?: string
          observacoes?: string | null
          parceiro_id?: string
          status?: string
          updated_at?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "parceiros_pagamentos_parceiro_id_fkey"
            columns: ["parceiro_id"]
            isOneToOne: false
            referencedRelation: "parceiros_fornecedores"
            referencedColumns: ["id"]
          },
        ]
      }
      patrimonio_itens: {
        Row: {
          created_at: string
          created_by: string
          data_aquisicao: string | null
          id: string
          localizacao: string | null
          nome: string
          numero_serie: string | null
          observacoes: string | null
          responsavel_id: string | null
          status: string
          tipo: string
          updated_at: string
          valor: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          data_aquisicao?: string | null
          id?: string
          localizacao?: string | null
          nome: string
          numero_serie?: string | null
          observacoes?: string | null
          responsavel_id?: string | null
          status?: string
          tipo?: string
          updated_at?: string
          valor?: number | null
        }
        Update: {
          created_at?: string
          created_by?: string
          data_aquisicao?: string | null
          id?: string
          localizacao?: string | null
          nome?: string
          numero_serie?: string | null
          observacoes?: string | null
          responsavel_id?: string | null
          status?: string
          tipo?: string
          updated_at?: string
          valor?: number | null
        }
        Relationships: []
      }
      patrimonio_manutencoes: {
        Row: {
          created_at: string
          created_by: string
          custo: number | null
          data_manutencao: string
          descricao: string | null
          id: string
          item_id: string
          tipo: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          custo?: number | null
          data_manutencao: string
          descricao?: string | null
          id?: string
          item_id: string
          tipo?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          custo?: number | null
          data_manutencao?: string
          descricao?: string | null
          id?: string
          item_id?: string
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "patrimonio_manutencoes_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "patrimonio_itens"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_clientes: {
        Row: {
          advbox_client_id: string | null
          bloqueado: boolean
          bloqueado_motivo: string | null
          consentimento_at: string | null
          consentimento_lgpd: boolean
          cpf: string
          cpf_digits: string | null
          created_at: string
          email: string | null
          id: string
          ip_ultimo_acesso: string | null
          last_login_at: string | null
          nome: string
          observacoes: string | null
          status: string
          status_sincronizacao: string | null
          ultima_sincronizacao_advbox: string | null
          ultima_sync_resultado: Json | null
          ultimo_acesso: string | null
          updated_at: string
          user_id: string | null
          whatsapp: string
          whatsapp_verificado: boolean
        }
        ComputedFields: never
        Insert: {
          advbox_client_id?: string | null
          bloqueado?: boolean
          bloqueado_motivo?: string | null
          consentimento_at?: string | null
          consentimento_lgpd?: boolean
          cpf: string
          cpf_digits?: never
          created_at?: string
          email?: string | null
          id?: string
          ip_ultimo_acesso?: string | null
          last_login_at?: string | null
          nome: string
          observacoes?: string | null
          status?: string
          status_sincronizacao?: string | null
          ultima_sincronizacao_advbox?: string | null
          ultima_sync_resultado?: Json | null
          ultimo_acesso?: string | null
          updated_at?: string
          user_id?: string | null
          whatsapp: string
          whatsapp_verificado?: boolean
        }
        Update: {
          advbox_client_id?: string | null
          bloqueado?: boolean
          bloqueado_motivo?: string | null
          consentimento_at?: string | null
          consentimento_lgpd?: boolean
          cpf?: string
          cpf_digits?: never
          created_at?: string
          email?: string | null
          id?: string
          ip_ultimo_acesso?: string | null
          last_login_at?: string | null
          nome?: string
          observacoes?: string | null
          status?: string
          status_sincronizacao?: string | null
          ultima_sincronizacao_advbox?: string | null
          ultima_sync_resultado?: Json | null
          ultimo_acesso?: string | null
          updated_at?: string
          user_id?: string | null
          whatsapp?: string
          whatsapp_verificado?: boolean
        }
        Relationships: []
      }
      portal_convites: {
        Row: {
          cancelado_at: string | null
          concluido_at: string | null
          cpf: string
          created_at: string
          criado_por: string | null
          enviado_at: string | null
          expires_at: string
          id: string
          iniciado_at: string | null
          nome: string | null
          status: string
          token: string
          visualizado_at: string | null
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          cancelado_at?: string | null
          concluido_at?: string | null
          cpf: string
          created_at?: string
          criado_por?: string | null
          enviado_at?: string | null
          expires_at?: string
          id?: string
          iniciado_at?: string | null
          nome?: string | null
          status?: string
          token?: string
          visualizado_at?: string | null
          whatsapp?: string | null
        }
        Update: {
          cancelado_at?: string | null
          concluido_at?: string | null
          cpf?: string
          created_at?: string
          criado_por?: string | null
          enviado_at?: string | null
          expires_at?: string
          id?: string
          iniciado_at?: string | null
          nome?: string | null
          status?: string
          token?: string
          visualizado_at?: string | null
          whatsapp?: string | null
        }
        Relationships: []
      }
      portal_documentos: {
        Row: {
          autorizado: boolean
          categoria: string | null
          created_at: string
          descricao: string | null
          id: string
          mime_type: string | null
          nome: string
          origem: string
          portal_cliente_id: string
          processo_id: string | null
          storage_path: string
          tamanho_bytes: number | null
          versao: number
        }
        ComputedFields: never
        Insert: {
          autorizado?: boolean
          categoria?: string | null
          created_at?: string
          descricao?: string | null
          id?: string
          mime_type?: string | null
          nome: string
          origem?: string
          portal_cliente_id: string
          processo_id?: string | null
          storage_path: string
          tamanho_bytes?: number | null
          versao?: number
        }
        Update: {
          autorizado?: boolean
          categoria?: string | null
          created_at?: string
          descricao?: string | null
          id?: string
          mime_type?: string | null
          nome?: string
          origem?: string
          portal_cliente_id?: string
          processo_id?: string | null
          storage_path?: string
          tamanho_bytes?: number | null
          versao?: number
        }
        Relationships: [
          {
            foreignKeyName: "portal_documentos_portal_cliente_id_fkey"
            columns: ["portal_cliente_id"]
            isOneToOne: false
            referencedRelation: "portal_clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_documentos_portal_cliente_id_fkey"
            columns: ["portal_cliente_id"]
            isOneToOne: false
            referencedRelation: "v_portal_clientes_admin"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_documentos_portal_cliente_id_fkey"
            columns: ["portal_cliente_id"]
            isOneToOne: false
            referencedRelation: "v_portal_diagnostico"
            referencedColumns: ["portal_cliente_id"]
          },
          {
            foreignKeyName: "portal_documentos_processo_id_fkey"
            columns: ["processo_id"]
            isOneToOne: false
            referencedRelation: "portal_processos_vinculados"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_duvidas: {
        Row: {
          created_at: string
          id: string
          portal_cliente_id: string
          processo_id: string | null
          respondida: boolean | null
          respondida_at: string | null
          respondida_por: string | null
          resposta: string | null
          texto: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          portal_cliente_id: string
          processo_id?: string | null
          respondida?: boolean | null
          respondida_at?: string | null
          respondida_por?: string | null
          resposta?: string | null
          texto: string
        }
        Update: {
          created_at?: string
          id?: string
          portal_cliente_id?: string
          processo_id?: string | null
          respondida?: boolean | null
          respondida_at?: string | null
          respondida_por?: string | null
          resposta?: string | null
          texto?: string
        }
        Relationships: [
          {
            foreignKeyName: "portal_duvidas_portal_cliente_id_fkey"
            columns: ["portal_cliente_id"]
            isOneToOne: false
            referencedRelation: "portal_clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_duvidas_portal_cliente_id_fkey"
            columns: ["portal_cliente_id"]
            isOneToOne: false
            referencedRelation: "v_portal_clientes_admin"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_duvidas_portal_cliente_id_fkey"
            columns: ["portal_cliente_id"]
            isOneToOne: false
            referencedRelation: "v_portal_diagnostico"
            referencedColumns: ["portal_cliente_id"]
          },
          {
            foreignKeyName: "portal_duvidas_processo_id_fkey"
            columns: ["processo_id"]
            isOneToOne: false
            referencedRelation: "portal_processos_vinculados"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_logs: {
        Row: {
          acao: string
          created_at: string
          detalhes: Json | null
          id: string
          ip: string | null
          portal_cliente_id: string | null
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          acao: string
          created_at?: string
          detalhes?: Json | null
          id?: string
          ip?: string | null
          portal_cliente_id?: string | null
          user_agent?: string | null
        }
        Update: {
          acao?: string
          created_at?: string
          detalhes?: Json | null
          id?: string
          ip?: string | null
          portal_cliente_id?: string | null
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "portal_logs_portal_cliente_id_fkey"
            columns: ["portal_cliente_id"]
            isOneToOne: false
            referencedRelation: "portal_clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_logs_portal_cliente_id_fkey"
            columns: ["portal_cliente_id"]
            isOneToOne: false
            referencedRelation: "v_portal_clientes_admin"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_logs_portal_cliente_id_fkey"
            columns: ["portal_cliente_id"]
            isOneToOne: false
            referencedRelation: "v_portal_diagnostico"
            referencedColumns: ["portal_cliente_id"]
          },
        ]
      }
      portal_movimentacoes: {
        Row: {
          advbox_movement_id: string | null
          created_at: string
          data_movimentacao: string | null
          enviada_at: string | null
          enviada_whatsapp: boolean | null
          explicacao_cliente: string | null
          explicacao_gerada_em: string | null
          explicacao_status: string
          explicacao_tentativas: number
          id: string
          importante: boolean | null
          o_que_acontece_agora: string | null
          o_que_aconteceu: string | null
          o_que_significa: string | null
          observacao_importante: string | null
          precisa_acao: boolean | null
          processo_id: string
          proximo_passo: string | null
          status_traducao: string | null
          status_whatsapp: string | null
          texto_hash: string | null
          texto_original: string | null
          texto_traduzido: string | null
          tipo_movimentacao: string | null
          traducao_atualizada_em: string | null
          traducao_erro: string | null
          traducao_tentativas: number | null
        }
        ComputedFields: never
        Insert: {
          advbox_movement_id?: string | null
          created_at?: string
          data_movimentacao?: string | null
          enviada_at?: string | null
          enviada_whatsapp?: boolean | null
          explicacao_cliente?: string | null
          explicacao_gerada_em?: string | null
          explicacao_status?: string
          explicacao_tentativas?: number
          id?: string
          importante?: boolean | null
          o_que_acontece_agora?: string | null
          o_que_aconteceu?: string | null
          o_que_significa?: string | null
          observacao_importante?: string | null
          precisa_acao?: boolean | null
          processo_id: string
          proximo_passo?: string | null
          status_traducao?: string | null
          status_whatsapp?: string | null
          texto_hash?: string | null
          texto_original?: string | null
          texto_traduzido?: string | null
          tipo_movimentacao?: string | null
          traducao_atualizada_em?: string | null
          traducao_erro?: string | null
          traducao_tentativas?: number | null
        }
        Update: {
          advbox_movement_id?: string | null
          created_at?: string
          data_movimentacao?: string | null
          enviada_at?: string | null
          enviada_whatsapp?: boolean | null
          explicacao_cliente?: string | null
          explicacao_gerada_em?: string | null
          explicacao_status?: string
          explicacao_tentativas?: number
          id?: string
          importante?: boolean | null
          o_que_acontece_agora?: string | null
          o_que_aconteceu?: string | null
          o_que_significa?: string | null
          observacao_importante?: string | null
          precisa_acao?: boolean | null
          processo_id?: string
          proximo_passo?: string | null
          status_traducao?: string | null
          status_whatsapp?: string | null
          texto_hash?: string | null
          texto_original?: string | null
          texto_traduzido?: string | null
          tipo_movimentacao?: string | null
          traducao_atualizada_em?: string | null
          traducao_erro?: string | null
          traducao_tentativas?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "portal_movimentacoes_processo_id_fkey"
            columns: ["processo_id"]
            isOneToOne: false
            referencedRelation: "portal_processos_vinculados"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_notif_prefs: {
        Row: {
          audiencias: boolean | null
          documentos: boolean | null
          pagamento: boolean | null
          portal_cliente_id: string
          receber_todas: boolean | null
          silenciar_informativas: boolean | null
          so_importantes: boolean | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          audiencias?: boolean | null
          documentos?: boolean | null
          pagamento?: boolean | null
          portal_cliente_id: string
          receber_todas?: boolean | null
          silenciar_informativas?: boolean | null
          so_importantes?: boolean | null
          updated_at?: string
        }
        Update: {
          audiencias?: boolean | null
          documentos?: boolean | null
          pagamento?: boolean | null
          portal_cliente_id?: string
          receber_todas?: boolean | null
          silenciar_informativas?: boolean | null
          so_importantes?: boolean | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "portal_notif_prefs_portal_cliente_id_fkey"
            columns: ["portal_cliente_id"]
            isOneToOne: true
            referencedRelation: "portal_clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_notif_prefs_portal_cliente_id_fkey"
            columns: ["portal_cliente_id"]
            isOneToOne: true
            referencedRelation: "v_portal_clientes_admin"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_notif_prefs_portal_cliente_id_fkey"
            columns: ["portal_cliente_id"]
            isOneToOne: true
            referencedRelation: "v_portal_diagnostico"
            referencedColumns: ["portal_cliente_id"]
          },
        ]
      }
      portal_processos_vinculados: {
        Row: {
          advbox_client_id: string | null
          advbox_process_id: string
          advogado_responsavel: string | null
          arquivado: boolean
          comarca: string | null
          created_at: string
          dados: Json | null
          id: string
          nome_simples: string | null
          numero_processo: string | null
          parte_contraria: string | null
          portal_cliente_id: string
          status: string | null
          status_amigavel: string | null
          tipo_acao: string | null
          tribunal: string | null
          ultima_atualizacao: string | null
          updated_at: string
          vara: string | null
        }
        ComputedFields: never
        Insert: {
          advbox_client_id?: string | null
          advbox_process_id: string
          advogado_responsavel?: string | null
          arquivado?: boolean
          comarca?: string | null
          created_at?: string
          dados?: Json | null
          id?: string
          nome_simples?: string | null
          numero_processo?: string | null
          parte_contraria?: string | null
          portal_cliente_id: string
          status?: string | null
          status_amigavel?: string | null
          tipo_acao?: string | null
          tribunal?: string | null
          ultima_atualizacao?: string | null
          updated_at?: string
          vara?: string | null
        }
        Update: {
          advbox_client_id?: string | null
          advbox_process_id?: string
          advogado_responsavel?: string | null
          arquivado?: boolean
          comarca?: string | null
          created_at?: string
          dados?: Json | null
          id?: string
          nome_simples?: string | null
          numero_processo?: string | null
          parte_contraria?: string | null
          portal_cliente_id?: string
          status?: string | null
          status_amigavel?: string | null
          tipo_acao?: string | null
          tribunal?: string | null
          ultima_atualizacao?: string | null
          updated_at?: string
          vara?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "portal_processos_vinculados_portal_cliente_id_fkey"
            columns: ["portal_cliente_id"]
            isOneToOne: false
            referencedRelation: "portal_clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_processos_vinculados_portal_cliente_id_fkey"
            columns: ["portal_cliente_id"]
            isOneToOne: false
            referencedRelation: "v_portal_clientes_admin"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_processos_vinculados_portal_cliente_id_fkey"
            columns: ["portal_cliente_id"]
            isOneToOne: false
            referencedRelation: "v_portal_diagnostico"
            referencedColumns: ["portal_cliente_id"]
          },
        ]
      }
      portal_verificacao_codigos: {
        Row: {
          code_hash: string
          cpf: string
          created_at: string
          expires_at: string
          finalidade: string
          id: string
          ip: string | null
          tentativas: number
          usado: boolean
          whatsapp: string
        }
        ComputedFields: never
        Insert: {
          code_hash: string
          cpf: string
          created_at?: string
          expires_at: string
          finalidade?: string
          id?: string
          ip?: string | null
          tentativas?: number
          usado?: boolean
          whatsapp: string
        }
        Update: {
          code_hash?: string
          cpf?: string
          created_at?: string
          expires_at?: string
          finalidade?: string
          id?: string
          ip?: string | null
          tentativas?: number
          usado?: boolean
          whatsapp?: string
        }
        Relationships: []
      }
      portal_vinculo_falhas: {
        Row: {
          cliente_nome: string | null
          cpf_digits: string | null
          created_at: string
          detalhes: Json | null
          id: string
          motivo: string
          portal_cliente_id: string | null
          resolvido: boolean
          resolvido_at: string | null
          resolvido_por: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cliente_nome?: string | null
          cpf_digits?: string | null
          created_at?: string
          detalhes?: Json | null
          id?: string
          motivo: string
          portal_cliente_id?: string | null
          resolvido?: boolean
          resolvido_at?: string | null
          resolvido_por?: string | null
          updated_at?: string
        }
        Update: {
          cliente_nome?: string | null
          cpf_digits?: string | null
          created_at?: string
          detalhes?: Json | null
          id?: string
          motivo?: string
          portal_cliente_id?: string | null
          resolvido?: boolean
          resolvido_at?: string | null
          resolvido_por?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "portal_vinculo_falhas_portal_cliente_id_fkey"
            columns: ["portal_cliente_id"]
            isOneToOne: false
            referencedRelation: "portal_clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_vinculo_falhas_portal_cliente_id_fkey"
            columns: ["portal_cliente_id"]
            isOneToOne: false
            referencedRelation: "v_portal_clientes_admin"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_vinculo_falhas_portal_cliente_id_fkey"
            columns: ["portal_cliente_id"]
            isOneToOne: false
            referencedRelation: "v_portal_diagnostico"
            referencedColumns: ["portal_cliente_id"]
          },
        ]
      }
      prazos_processuais: {
        Row: {
          created_at: string
          data_prazo: string
          descricao: string | null
          id: string
          lawsuit_advbox_id: number | null
          notificado_3dias: boolean | null
          notificado_7dias: boolean | null
          notificado_vencido: boolean | null
          processo_id: string | null
          responsavel_id: string
          sentenca_id: string | null
          sentenca_recurso_id: string | null
          status: string
          tipo_prazo: string
          titulo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          data_prazo: string
          descricao?: string | null
          id?: string
          lawsuit_advbox_id?: number | null
          notificado_3dias?: boolean | null
          notificado_7dias?: boolean | null
          notificado_vencido?: boolean | null
          processo_id?: string | null
          responsavel_id: string
          sentenca_id?: string | null
          sentenca_recurso_id?: string | null
          status?: string
          tipo_prazo?: string
          titulo: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          data_prazo?: string
          descricao?: string | null
          id?: string
          lawsuit_advbox_id?: number | null
          notificado_3dias?: boolean | null
          notificado_7dias?: boolean | null
          notificado_vencido?: boolean | null
          processo_id?: string | null
          responsavel_id?: string
          sentenca_id?: string | null
          sentenca_recurso_id?: string | null
          status?: string
          tipo_prazo?: string
          titulo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "prazos_processuais_processo_id_fkey"
            columns: ["processo_id"]
            isOneToOne: false
            referencedRelation: "processos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prazos_processuais_sentenca_id_fkey"
            columns: ["sentenca_id"]
            isOneToOne: false
            referencedRelation: "sentencas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prazos_processuais_sentenca_recurso_id_fkey"
            columns: ["sentenca_recurso_id"]
            isOneToOne: true
            referencedRelation: "sentencas_recursos"
            referencedColumns: ["id"]
          },
        ]
      }
      precat_sheet_registros: {
        Row: {
          aba: string
          beneficiario: string | null
          categoria: string
          chave_pix: string | null
          client_name_resolution_reason: string | null
          client_name_source: string
          cliente: string | null
          cpf: string | null
          created_at: string
          created_by: string | null
          dados_bancarios: string | null
          data_expedicao: string | null
          data_pagamento: string | null
          data_pagamento_texto: string | null
          data_vencimento: string | null
          dedupe_key: string
          edited_at: string | null
          edited_by: string | null
          excluido_em: string | null
          excluido_por: string | null
          forma_recebimento: string | null
          honorarios: number | null
          honorarios_contratuais: number | null
          honorarios_sucumbenciais: number | null
          id: string
          linha: number | null
          numero_documento: string | null
          numero_processo: string | null
          observacoes: string | null
          orgao_julgador: string | null
          origem: string
          overrides: NonNullable<Json>
          percentual_honorarios: number | null
          raw: Json | null
          situacao: string | null
          status: string
          sync_id: string | null
          synced_at: string
          telefone: string | null
          tipo_beneficio: string | null
          tribunal: string | null
          updated_at: string
          valor_bruto: number | null
          valor_liquido: number | null
          vara: string | null
        }
        ComputedFields: never
        Insert: {
          aba: string
          beneficiario?: string | null
          categoria: string
          chave_pix?: string | null
          client_name_resolution_reason?: string | null
          client_name_source?: string
          cliente?: string | null
          cpf?: string | null
          created_at?: string
          created_by?: string | null
          dados_bancarios?: string | null
          data_expedicao?: string | null
          data_pagamento?: string | null
          data_pagamento_texto?: string | null
          data_vencimento?: string | null
          dedupe_key: string
          edited_at?: string | null
          edited_by?: string | null
          excluido_em?: string | null
          excluido_por?: string | null
          forma_recebimento?: string | null
          honorarios?: number | null
          honorarios_contratuais?: number | null
          honorarios_sucumbenciais?: number | null
          id?: string
          linha?: number | null
          numero_documento?: string | null
          numero_processo?: string | null
          observacoes?: string | null
          orgao_julgador?: string | null
          origem?: string
          overrides?: NonNullable<Json>
          percentual_honorarios?: number | null
          raw?: Json | null
          situacao?: string | null
          status?: string
          sync_id?: string | null
          synced_at?: string
          telefone?: string | null
          tipo_beneficio?: string | null
          tribunal?: string | null
          updated_at?: string
          valor_bruto?: number | null
          valor_liquido?: number | null
          vara?: string | null
        }
        Update: {
          aba?: string
          beneficiario?: string | null
          categoria?: string
          chave_pix?: string | null
          client_name_resolution_reason?: string | null
          client_name_source?: string
          cliente?: string | null
          cpf?: string | null
          created_at?: string
          created_by?: string | null
          dados_bancarios?: string | null
          data_expedicao?: string | null
          data_pagamento?: string | null
          data_pagamento_texto?: string | null
          data_vencimento?: string | null
          dedupe_key?: string
          edited_at?: string | null
          edited_by?: string | null
          excluido_em?: string | null
          excluido_por?: string | null
          forma_recebimento?: string | null
          honorarios?: number | null
          honorarios_contratuais?: number | null
          honorarios_sucumbenciais?: number | null
          id?: string
          linha?: number | null
          numero_documento?: string | null
          numero_processo?: string | null
          observacoes?: string | null
          orgao_julgador?: string | null
          origem?: string
          overrides?: NonNullable<Json>
          percentual_honorarios?: number | null
          raw?: Json | null
          situacao?: string | null
          status?: string
          sync_id?: string | null
          synced_at?: string
          telefone?: string | null
          tipo_beneficio?: string | null
          tribunal?: string | null
          updated_at?: string
          valor_bruto?: number | null
          valor_liquido?: number | null
          vara?: string | null
        }
        Relationships: []
      }
      precat_sheet_sync_state: {
        Row: {
          created_at: string
          file_id: string | null
          file_modified_time: string | null
          file_name: string | null
          id: boolean
          last_sync_at: string | null
          por_categoria: NonNullable<Json>
          total_registros: number
          ultimo_erro: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          file_id?: string | null
          file_modified_time?: string | null
          file_name?: string | null
          id?: boolean
          last_sync_at?: string | null
          por_categoria?: NonNullable<Json>
          total_registros?: number
          ultimo_erro?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          file_id?: string | null
          file_modified_time?: string | null
          file_name?: string | null
          id?: boolean
          last_sync_at?: string | null
          por_categoria?: NonNullable<Json>
          total_registros?: number
          ultimo_erro?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      precatorio_observacoes: {
        Row: {
          created_at: string
          created_by: string
          id: string
          precatorio_id: string
          texto: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          id?: string
          precatorio_id: string
          texto: string
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          precatorio_id?: string
          texto?: string
        }
        Relationships: [
          {
            foreignKeyName: "precatorio_observacoes_precatorio_id_fkey"
            columns: ["precatorio_id"]
            isOneToOne: false
            referencedRelation: "precatorios"
            referencedColumns: ["id"]
          },
        ]
      }
      precatorios: {
        Row: {
          ano_inscricao: number | null
          created_at: string
          created_by: string
          ente_devedor: string | null
          fase: string
          id: string
          nome_cliente: string
          numero_precatorio: string | null
          numero_processo: string
          previsao_pagamento: string | null
          responsavel_interno: string | null
          situacao: string
          tipo_acao: string
          updated_at: string
          valor: number
        }
        ComputedFields: never
        Insert: {
          ano_inscricao?: number | null
          created_at?: string
          created_by: string
          ente_devedor?: string | null
          fase?: string
          id?: string
          nome_cliente: string
          numero_precatorio?: string | null
          numero_processo: string
          previsao_pagamento?: string | null
          responsavel_interno?: string | null
          situacao?: string
          tipo_acao?: string
          updated_at?: string
          valor?: number
        }
        Update: {
          ano_inscricao?: number | null
          created_at?: string
          created_by?: string
          ente_devedor?: string | null
          fase?: string
          id?: string
          nome_cliente?: string
          numero_precatorio?: string | null
          numero_processo?: string
          previsao_pagamento?: string | null
          responsavel_interno?: string | null
          situacao?: string
          tipo_acao?: string
          updated_at?: string
          valor?: number
        }
        Relationships: []
      }
      processo_andamentos: {
        Row: {
          complemento: string | null
          created_at: string | null
          data_movimentacao: string | null
          descricao: string
          fonte: string | null
          id: string
          numero_processo: string
          processo_id: string | null
          tipo: string | null
          tribunal: string | null
        }
        ComputedFields: never
        Insert: {
          complemento?: string | null
          created_at?: string | null
          data_movimentacao?: string | null
          descricao: string
          fonte?: string | null
          id?: string
          numero_processo: string
          processo_id?: string | null
          tipo?: string | null
          tribunal?: string | null
        }
        Update: {
          complemento?: string | null
          created_at?: string | null
          data_movimentacao?: string | null
          descricao?: string
          fonte?: string | null
          id?: string
          numero_processo?: string
          processo_id?: string | null
          tipo?: string | null
          tribunal?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "processo_andamentos_processo_id_fkey"
            columns: ["processo_id"]
            isOneToOne: false
            referencedRelation: "processos"
            referencedColumns: ["id"]
          },
        ]
      }
      processos: {
        Row: {
          advogado_responsavel_id: string
          cliente_nome: string | null
          cliente_user_id: string | null
          comarca: string | null
          created_at: string
          data_distribuicao: string | null
          data_encerramento: string | null
          descricao: string | null
          fase: Database["public"]["Enums"]["fase_processual"]
          id: string
          numero_processo: string
          observacoes: string | null
          resultado: Database["public"]["Enums"]["resultado_processo"] | null
          sgp_id: string | null
          sgp_sincronizado: boolean | null
          sgp_ultima_sincronizacao: string | null
          status: Database["public"]["Enums"]["status_processo"]
          status_consulta: string | null
          tipo: Database["public"]["Enums"]["tipo_processo"]
          titulo: string
          tribunal: string | null
          ultima_consulta_tribunal: string | null
          updated_at: string
          valor_causa: number | null
          vara: string | null
        }
        ComputedFields: never
        Insert: {
          advogado_responsavel_id: string
          cliente_nome?: string | null
          cliente_user_id?: string | null
          comarca?: string | null
          created_at?: string
          data_distribuicao?: string | null
          data_encerramento?: string | null
          descricao?: string | null
          fase?: Database["public"]["Enums"]["fase_processual"]
          id?: string
          numero_processo: string
          observacoes?: string | null
          resultado?: Database["public"]["Enums"]["resultado_processo"] | null
          sgp_id?: string | null
          sgp_sincronizado?: boolean | null
          sgp_ultima_sincronizacao?: string | null
          status?: Database["public"]["Enums"]["status_processo"]
          status_consulta?: string | null
          tipo?: Database["public"]["Enums"]["tipo_processo"]
          titulo: string
          tribunal?: string | null
          ultima_consulta_tribunal?: string | null
          updated_at?: string
          valor_causa?: number | null
          vara?: string | null
        }
        Update: {
          advogado_responsavel_id?: string
          cliente_nome?: string | null
          cliente_user_id?: string | null
          comarca?: string | null
          created_at?: string
          data_distribuicao?: string | null
          data_encerramento?: string | null
          descricao?: string | null
          fase?: Database["public"]["Enums"]["fase_processual"]
          id?: string
          numero_processo?: string
          observacoes?: string | null
          resultado?: Database["public"]["Enums"]["resultado_processo"] | null
          sgp_id?: string | null
          sgp_sincronizado?: boolean | null
          sgp_ultima_sincronizacao?: string | null
          status?: Database["public"]["Enums"]["status_processo"]
          status_consulta?: string | null
          tipo?: Database["public"]["Enums"]["tipo_processo"]
          titulo?: string
          tribunal?: string | null
          ultima_consulta_tribunal?: string | null
          updated_at?: string
          valor_causa?: number | null
          vara?: string | null
        }
        Relationships: []
      }
      procuracoes: {
        Row: {
          cliente_cpf: string | null
          cliente_endereco: string | null
          cliente_id: string | null
          cliente_nome: string
          created_at: string
          created_by: string
          foro: string | null
          id: string
          observacoes: string | null
          poderes: string | null
          status: string
          tipo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cliente_cpf?: string | null
          cliente_endereco?: string | null
          cliente_id?: string | null
          cliente_nome: string
          created_at?: string
          created_by: string
          foro?: string | null
          id?: string
          observacoes?: string | null
          poderes?: string | null
          status?: string
          tipo?: string
          updated_at?: string
        }
        Update: {
          cliente_cpf?: string | null
          cliente_endereco?: string | null
          cliente_id?: string | null
          cliente_nome?: string
          created_at?: string
          created_by?: string
          foro?: string | null
          id?: string
          observacoes?: string | null
          poderes?: string | null
          status?: string
          tipo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "procuracoes_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "crm_clientes"
            referencedColumns: ["id"]
          },
        ]
      }
      produtividade_logs: {
        Row: {
          created_at: string
          data: string
          descricao: string | null
          horas: number
          id: string
          projeto_id: string | null
          tipo_atividade: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          data?: string
          descricao?: string | null
          horas?: number
          id?: string
          projeto_id?: string | null
          tipo_atividade?: string
          user_id: string
        }
        Update: {
          created_at?: string
          data?: string
          descricao?: string | null
          horas?: number
          id?: string
          projeto_id?: string | null
          tipo_atividade?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "produtividade_logs_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos"
            referencedColumns: ["id"]
          },
        ]
      }
      produtividade_metas: {
        Row: {
          created_at: string
          id: string
          meta_valor: number
          tipo: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          meta_valor?: number
          tipo?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          meta_valor?: number
          tipo?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          address: string | null
          address_number: string | null
          approved: boolean
          avatar_url: string | null
          birth_date: string | null
          cargo: string | null
          celular: string | null
          cep: string | null
          city: string | null
          complement: string | null
          cpf: string | null
          created_at: string
          full_name: string | null
          id: string
          join_date: string | null
          language_preference: string | null
          neighborhood: string | null
          notify_email: boolean
          notify_push: boolean
          notify_whatsapp: boolean
          oab: string | null
          onboarding_completed: boolean
          phone: string | null
          rg: string | null
          state: string | null
          theme_preference: string | null
          updated_at: string
          user_id: string
          user_kind: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          address_number?: string | null
          approved?: boolean
          avatar_url?: string | null
          birth_date?: string | null
          cargo?: string | null
          celular?: string | null
          cep?: string | null
          city?: string | null
          complement?: string | null
          cpf?: string | null
          created_at?: string
          full_name?: string | null
          id?: string
          join_date?: string | null
          language_preference?: string | null
          neighborhood?: string | null
          notify_email?: boolean
          notify_push?: boolean
          notify_whatsapp?: boolean
          oab?: string | null
          onboarding_completed?: boolean
          phone?: string | null
          rg?: string | null
          state?: string | null
          theme_preference?: string | null
          updated_at?: string
          user_id: string
          user_kind?: string
        }
        Update: {
          address?: string | null
          address_number?: string | null
          approved?: boolean
          avatar_url?: string | null
          birth_date?: string | null
          cargo?: string | null
          celular?: string | null
          cep?: string | null
          city?: string | null
          complement?: string | null
          cpf?: string | null
          created_at?: string
          full_name?: string | null
          id?: string
          join_date?: string | null
          language_preference?: string | null
          neighborhood?: string | null
          notify_email?: boolean
          notify_push?: boolean
          notify_whatsapp?: boolean
          oab?: string | null
          onboarding_completed?: boolean
          phone?: string | null
          rg?: string | null
          state?: string | null
          theme_preference?: string | null
          updated_at?: string
          user_id?: string
          user_kind?: string
        }
        Relationships: []
      }
      projeto_tarefas: {
        Row: {
          created_at: string
          data_fim: string | null
          data_inicio: string | null
          descricao: string | null
          id: string
          ordem: number | null
          prazo: string | null
          prioridade: string
          projeto_id: string
          responsavel_id: string
          status: string
          titulo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          data_fim?: string | null
          data_inicio?: string | null
          descricao?: string | null
          id?: string
          ordem?: number | null
          prazo?: string | null
          prioridade?: string
          projeto_id: string
          responsavel_id: string
          status?: string
          titulo: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          data_fim?: string | null
          data_inicio?: string | null
          descricao?: string | null
          id?: string
          ordem?: number | null
          prazo?: string | null
          prioridade?: string
          projeto_id?: string
          responsavel_id?: string
          status?: string
          titulo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "projeto_tarefas_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos"
            referencedColumns: ["id"]
          },
        ]
      }
      projetos: {
        Row: {
          created_at: string
          created_by: string
          data_fim_estimada: string | null
          data_inicio: string | null
          descricao: string | null
          id: string
          nome: string
          responsavel_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          data_fim_estimada?: string | null
          data_inicio?: string | null
          descricao?: string | null
          id?: string
          nome: string
          responsavel_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          data_fim_estimada?: string | null
          data_inicio?: string | null
          descricao?: string | null
          id?: string
          nome?: string
          responsavel_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      publicacoes_dje: {
        Row: {
          conteudo: string | null
          created_at: string
          data_disponibilizacao: string | null
          data_publicacao: string | null
          destinatario: string | null
          hash: string
          id: string
          meio: string
          nome_advogado: string | null
          numero_comunicacao: string | null
          numero_processo: string | null
          raw_data: Json | null
          siglatribunal: string | null
          tipo_comunicacao: string | null
          tribunal: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          conteudo?: string | null
          created_at?: string
          data_disponibilizacao?: string | null
          data_publicacao?: string | null
          destinatario?: string | null
          hash: string
          id?: string
          meio: string
          nome_advogado?: string | null
          numero_comunicacao?: string | null
          numero_processo?: string | null
          raw_data?: Json | null
          siglatribunal?: string | null
          tipo_comunicacao?: string | null
          tribunal?: string | null
          updated_at?: string
        }
        Update: {
          conteudo?: string | null
          created_at?: string
          data_disponibilizacao?: string | null
          data_publicacao?: string | null
          destinatario?: string | null
          hash?: string
          id?: string
          meio?: string
          nome_advogado?: string | null
          numero_comunicacao?: string | null
          numero_processo?: string | null
          raw_data?: Json | null
          siglatribunal?: string | null
          tipo_comunicacao?: string | null
          tribunal?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      publicacoes_dje_reads: {
        Row: {
          id: string
          publicacao_id: string
          read_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          publicacao_id: string
          read_at?: string
          user_id: string
        }
        Update: {
          id?: string
          publicacao_id?: string
          read_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "publicacoes_dje_reads_publicacao_id_fkey"
            columns: ["publicacao_id"]
            isOneToOne: false
            referencedRelation: "publicacoes_dje"
            referencedColumns: ["id"]
          },
        ]
      }
      quick_responses: {
        Row: {
          content: string
          created_at: string
          id: string
          shortcut: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          shortcut: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          shortcut?: string
          user_id?: string
        }
        Relationships: []
      }
      recibos_notas: {
        Row: {
          cpf_cnpj_pagador: string | null
          created_at: string
          created_by: string
          data_emissao: string
          id: string
          nome_pagador: string
          numero_oab: string | null
          referente: string | null
          status: string
          tipo: string
          updated_at: string
          valor: number
        }
        ComputedFields: never
        Insert: {
          cpf_cnpj_pagador?: string | null
          created_at?: string
          created_by: string
          data_emissao?: string
          id?: string
          nome_pagador: string
          numero_oab?: string | null
          referente?: string | null
          status?: string
          tipo?: string
          updated_at?: string
          valor?: number
        }
        Update: {
          cpf_cnpj_pagador?: string | null
          created_at?: string
          created_by?: string
          data_emissao?: string
          id?: string
          nome_pagador?: string
          numero_oab?: string | null
          referente?: string | null
          status?: string
          tipo?: string
          updated_at?: string
          valor?: number
        }
        Relationships: []
      }
      reservas_salas: {
        Row: {
          assunto: string
          created_at: string
          data_reserva: string
          hora_fim: string
          hora_inicio: string
          id: string
          participantes: string[] | null
          sala_id: string
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          assunto: string
          created_at?: string
          data_reserva: string
          hora_fim: string
          hora_inicio: string
          id?: string
          participantes?: string[] | null
          sala_id: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          assunto?: string
          created_at?: string
          data_reserva?: string
          hora_fim?: string
          hora_inicio?: string
          id?: string
          participantes?: string[] | null
          sala_id?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reservas_salas_sala_id_fkey"
            columns: ["sala_id"]
            isOneToOne: false
            referencedRelation: "salas_reuniao"
            referencedColumns: ["id"]
          },
        ]
      }
      rh_aniversario_mensagens: {
        Row: {
          created_at: string
          destinatario_id: string
          id: string
          mensagem: string
          remetente_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          destinatario_id: string
          id?: string
          mensagem: string
          remetente_id: string
        }
        Update: {
          created_at?: string
          destinatario_id?: string
          id?: string
          mensagem?: string
          remetente_id?: string
        }
        Relationships: []
      }
      rh_aplicacao_eventos: {
        Row: {
          aplicacao_id: string
          created_at: string
          created_by: string | null
          etapa_anterior: string | null
          etapa_nova: string | null
          id: string
          nota: number | null
          observacao: string | null
        }
        ComputedFields: never
        Insert: {
          aplicacao_id: string
          created_at?: string
          created_by?: string | null
          etapa_anterior?: string | null
          etapa_nova?: string | null
          id?: string
          nota?: number | null
          observacao?: string | null
        }
        Update: {
          aplicacao_id?: string
          created_at?: string
          created_by?: string | null
          etapa_anterior?: string | null
          etapa_nova?: string | null
          id?: string
          nota?: number | null
          observacao?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rh_aplicacao_eventos_aplicacao_id_fkey"
            columns: ["aplicacao_id"]
            isOneToOne: false
            referencedRelation: "rh_aplicacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      rh_aplicacoes: {
        Row: {
          avaliacao: number | null
          candidato_id: string
          created_at: string
          etapa: string
          feedback: string | null
          id: string
          respostas_customizadas: Json | null
          updated_at: string
          vaga_id: string
        }
        ComputedFields: never
        Insert: {
          avaliacao?: number | null
          candidato_id: string
          created_at?: string
          etapa?: string
          feedback?: string | null
          id?: string
          respostas_customizadas?: Json | null
          updated_at?: string
          vaga_id: string
        }
        Update: {
          avaliacao?: number | null
          candidato_id?: string
          created_at?: string
          etapa?: string
          feedback?: string | null
          id?: string
          respostas_customizadas?: Json | null
          updated_at?: string
          vaga_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rh_aplicacoes_candidato_id_fkey"
            columns: ["candidato_id"]
            isOneToOne: false
            referencedRelation: "rh_candidatos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rh_aplicacoes_vaga_id_fkey"
            columns: ["vaga_id"]
            isOneToOne: false
            referencedRelation: "rh_vagas"
            referencedColumns: ["id"]
          },
        ]
      }
      rh_candidatos: {
        Row: {
          area_interesse: string | null
          banco_talentos: boolean | null
          cidade: string | null
          created_at: string
          curriculo_url: string | null
          email: string | null
          estado: string | null
          experiencia_anos: number | null
          favorito: boolean
          foto_url: string | null
          habilidades: string[] | null
          id: string
          linkedin: string | null
          nome: string
          notificar_vagas: boolean
          observacoes: string | null
          profissao: string | null
          telefone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          area_interesse?: string | null
          banco_talentos?: boolean | null
          cidade?: string | null
          created_at?: string
          curriculo_url?: string | null
          email?: string | null
          estado?: string | null
          experiencia_anos?: number | null
          favorito?: boolean
          foto_url?: string | null
          habilidades?: string[] | null
          id?: string
          linkedin?: string | null
          nome: string
          notificar_vagas?: boolean
          observacoes?: string | null
          profissao?: string | null
          telefone?: string | null
          updated_at?: string
        }
        Update: {
          area_interesse?: string | null
          banco_talentos?: boolean | null
          cidade?: string | null
          created_at?: string
          curriculo_url?: string | null
          email?: string | null
          estado?: string | null
          experiencia_anos?: number | null
          favorito?: boolean
          foto_url?: string | null
          habilidades?: string[] | null
          id?: string
          linkedin?: string | null
          nome?: string
          notificar_vagas?: boolean
          observacoes?: string | null
          profissao?: string | null
          telefone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      rh_certificacoes: {
        Row: {
          created_at: string
          curso_id: string | null
          data_emissao: string
          data_validade: string | null
          id: string
          nome: string
          tipo: string
          url_certificado: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          curso_id?: string | null
          data_emissao?: string
          data_validade?: string | null
          id?: string
          nome: string
          tipo?: string
          url_certificado?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          curso_id?: string | null
          data_emissao?: string
          data_validade?: string | null
          id?: string
          nome?: string
          tipo?: string
          url_certificado?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rh_certificacoes_curso_id_fkey"
            columns: ["curso_id"]
            isOneToOne: false
            referencedRelation: "rh_cursos"
            referencedColumns: ["id"]
          },
        ]
      }
      rh_colaboradores: {
        Row: {
          advbox_user_id: number | null
          cargo: string
          cpf: string | null
          created_at: string
          created_by: string | null
          dados_bancarios: string | null
          data_admissao: string | null
          data_nascimento: string | null
          departamento_id: string | null
          email_corporativo: string | null
          email_pessoal: string | null
          endereco: string | null
          foto_url: string | null
          gerente_id: string | null
          id: string
          nome: string
          observacoes: string | null
          origem: string
          rg: string | null
          salario: number | null
          setor: string | null
          status: string
          telefone: string | null
          tipo_contrato: string | null
          unidade: string | null
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          advbox_user_id?: number | null
          cargo: string
          cpf?: string | null
          created_at?: string
          created_by?: string | null
          dados_bancarios?: string | null
          data_admissao?: string | null
          data_nascimento?: string | null
          departamento_id?: string | null
          email_corporativo?: string | null
          email_pessoal?: string | null
          endereco?: string | null
          foto_url?: string | null
          gerente_id?: string | null
          id?: string
          nome: string
          observacoes?: string | null
          origem?: string
          rg?: string | null
          salario?: number | null
          setor?: string | null
          status?: string
          telefone?: string | null
          tipo_contrato?: string | null
          unidade?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          advbox_user_id?: number | null
          cargo?: string
          cpf?: string | null
          created_at?: string
          created_by?: string | null
          dados_bancarios?: string | null
          data_admissao?: string | null
          data_nascimento?: string | null
          departamento_id?: string | null
          email_corporativo?: string | null
          email_pessoal?: string | null
          endereco?: string | null
          foto_url?: string | null
          gerente_id?: string | null
          id?: string
          nome?: string
          observacoes?: string | null
          origem?: string
          rg?: string | null
          salario?: number | null
          setor?: string | null
          status?: string
          telefone?: string | null
          tipo_contrato?: string | null
          unidade?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rh_colaboradores_departamento_id_fkey"
            columns: ["departamento_id"]
            isOneToOne: false
            referencedRelation: "rh_departamentos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rh_colaboradores_gerente_id_fkey"
            columns: ["gerente_id"]
            isOneToOne: false
            referencedRelation: "rh_colaboradores"
            referencedColumns: ["id"]
          },
        ]
      }
      rh_colaboradores_detalhes: {
        Row: {
          advbox_user_id: number
          cargo: string | null
          colaborador_id: string | null
          created_at: string
          data_admissao: string | null
          data_nascimento: string | null
          departamento_id: string | null
          documentos: NonNullable<Json>
          email_pessoal: string | null
          endereco: string | null
          foto_url: string | null
          gestor_id: string | null
          id: string
          observacoes: string | null
          setor: string | null
          status: string
          telefone: string | null
          unidade: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          advbox_user_id: number
          cargo?: string | null
          colaborador_id?: string | null
          created_at?: string
          data_admissao?: string | null
          data_nascimento?: string | null
          departamento_id?: string | null
          documentos?: NonNullable<Json>
          email_pessoal?: string | null
          endereco?: string | null
          foto_url?: string | null
          gestor_id?: string | null
          id?: string
          observacoes?: string | null
          setor?: string | null
          status?: string
          telefone?: string | null
          unidade?: string | null
          updated_at?: string
        }
        Update: {
          advbox_user_id?: number
          cargo?: string | null
          colaborador_id?: string | null
          created_at?: string
          data_admissao?: string | null
          data_nascimento?: string | null
          departamento_id?: string | null
          documentos?: NonNullable<Json>
          email_pessoal?: string | null
          endereco?: string | null
          foto_url?: string | null
          gestor_id?: string | null
          id?: string
          observacoes?: string | null
          setor?: string | null
          status?: string
          telefone?: string | null
          unidade?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "rh_colaboradores_detalhes_colaborador_id_fkey"
            columns: ["colaborador_id"]
            isOneToOne: false
            referencedRelation: "rh_colaboradores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rh_colaboradores_detalhes_departamento_id_fkey"
            columns: ["departamento_id"]
            isOneToOne: false
            referencedRelation: "rh_departamentos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rh_colaboradores_detalhes_gestor_id_fkey"
            columns: ["gestor_id"]
            isOneToOne: false
            referencedRelation: "rh_colaboradores"
            referencedColumns: ["id"]
          },
        ]
      }
      rh_curso_modulos: {
        Row: {
          created_at: string
          curso_id: string
          descricao: string | null
          duracao_minutos: number | null
          id: string
          ordem: number | null
          titulo: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          curso_id: string
          descricao?: string | null
          duracao_minutos?: number | null
          id?: string
          ordem?: number | null
          titulo: string
        }
        Update: {
          created_at?: string
          curso_id?: string
          descricao?: string | null
          duracao_minutos?: number | null
          id?: string
          ordem?: number | null
          titulo?: string
        }
        Relationships: [
          {
            foreignKeyName: "rh_curso_modulos_curso_id_fkey"
            columns: ["curso_id"]
            isOneToOne: false
            referencedRelation: "rh_cursos"
            referencedColumns: ["id"]
          },
        ]
      }
      rh_cursos: {
        Row: {
          area: string | null
          created_at: string
          created_by: string
          descricao: string | null
          duracao_horas: number | null
          id: string
          instrutor: string | null
          material_url: string | null
          status: string
          titulo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          area?: string | null
          created_at?: string
          created_by: string
          descricao?: string | null
          duracao_horas?: number | null
          id?: string
          instrutor?: string | null
          material_url?: string | null
          status?: string
          titulo: string
          updated_at?: string
        }
        Update: {
          area?: string | null
          created_at?: string
          created_by?: string
          descricao?: string | null
          duracao_horas?: number | null
          id?: string
          instrutor?: string | null
          material_url?: string | null
          status?: string
          titulo?: string
          updated_at?: string
        }
        Relationships: []
      }
      rh_departamentos: {
        Row: {
          created_at: string
          descricao: string | null
          id: string
          nome: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          descricao?: string | null
          id?: string
          nome: string
        }
        Update: {
          created_at?: string
          descricao?: string | null
          id?: string
          nome?: string
        }
        Relationships: []
      }
      rh_ferias_ausencias: {
        Row: {
          aprovado_por: string | null
          created_at: string
          data_fim: string
          data_inicio: string
          id: string
          justificativa_rejeicao: string | null
          motivo: string | null
          status: string
          tipo: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          aprovado_por?: string | null
          created_at?: string
          data_fim: string
          data_inicio: string
          id?: string
          justificativa_rejeicao?: string | null
          motivo?: string | null
          status?: string
          tipo?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          aprovado_por?: string | null
          created_at?: string
          data_fim?: string
          data_inicio?: string
          id?: string
          justificativa_rejeicao?: string | null
          motivo?: string | null
          status?: string
          tipo?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      rh_home_office: {
        Row: {
          aprovado_por: string | null
          created_at: string
          data: string
          id: string
          justificativa_rejeicao: string | null
          motivo: string | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          aprovado_por?: string | null
          created_at?: string
          data: string
          id?: string
          justificativa_rejeicao?: string | null
          motivo?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          aprovado_por?: string | null
          created_at?: string
          data?: string
          id?: string
          justificativa_rejeicao?: string | null
          motivo?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      rh_inscricoes: {
        Row: {
          certificado_emitido: boolean
          created_at: string
          curso_id: string
          data_conclusao: string | null
          id: string
          leitura_confirmada: boolean
          nota: number | null
          progresso: number
          prova_respostas: Json | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          certificado_emitido?: boolean
          created_at?: string
          curso_id: string
          data_conclusao?: string | null
          id?: string
          leitura_confirmada?: boolean
          nota?: number | null
          progresso?: number
          prova_respostas?: Json | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          certificado_emitido?: boolean
          created_at?: string
          curso_id?: string
          data_conclusao?: string | null
          id?: string
          leitura_confirmada?: boolean
          nota?: number | null
          progresso?: number
          prova_respostas?: Json | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rh_inscricoes_curso_id_fkey"
            columns: ["curso_id"]
            isOneToOne: false
            referencedRelation: "rh_cursos"
            referencedColumns: ["id"]
          },
        ]
      }
      rh_modulos_concluidos: {
        Row: {
          concluido_em: string
          id: string
          modulo_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          concluido_em?: string
          id?: string
          modulo_id: string
          user_id: string
        }
        Update: {
          concluido_em?: string
          id?: string
          modulo_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rh_modulos_concluidos_modulo_id_fkey"
            columns: ["modulo_id"]
            isOneToOne: false
            referencedRelation: "rh_curso_modulos"
            referencedColumns: ["id"]
          },
        ]
      }
      rh_onboarding_tarefas: {
        Row: {
          created_at: string
          descricao: string | null
          id: string
          onboarding_id: string
          ordem: number | null
          prazo: string | null
          responsavel_id: string | null
          status: string
          titulo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          descricao?: string | null
          id?: string
          onboarding_id: string
          ordem?: number | null
          prazo?: string | null
          responsavel_id?: string | null
          status?: string
          titulo: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          descricao?: string | null
          id?: string
          onboarding_id?: string
          ordem?: number | null
          prazo?: string | null
          responsavel_id?: string | null
          status?: string
          titulo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "rh_onboarding_tarefas_onboarding_id_fkey"
            columns: ["onboarding_id"]
            isOneToOne: false
            referencedRelation: "rh_onboardings"
            referencedColumns: ["id"]
          },
        ]
      }
      rh_onboarding_template_itens: {
        Row: {
          created_at: string
          descricao: string | null
          id: string
          ordem: number | null
          prazo_dias: number | null
          responsavel_padrao: string | null
          template_id: string
          titulo: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          descricao?: string | null
          id?: string
          ordem?: number | null
          prazo_dias?: number | null
          responsavel_padrao?: string | null
          template_id: string
          titulo: string
        }
        Update: {
          created_at?: string
          descricao?: string | null
          id?: string
          ordem?: number | null
          prazo_dias?: number | null
          responsavel_padrao?: string | null
          template_id?: string
          titulo?: string
        }
        Relationships: [
          {
            foreignKeyName: "rh_onboarding_template_itens_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "rh_onboarding_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      rh_onboarding_templates: {
        Row: {
          cargo: string | null
          created_at: string
          created_by: string
          departamento_id: string | null
          id: string
          nome: string
        }
        ComputedFields: never
        Insert: {
          cargo?: string | null
          created_at?: string
          created_by: string
          departamento_id?: string | null
          id?: string
          nome: string
        }
        Update: {
          cargo?: string | null
          created_at?: string
          created_by?: string
          departamento_id?: string | null
          id?: string
          nome?: string
        }
        Relationships: [
          {
            foreignKeyName: "rh_onboarding_templates_departamento_id_fkey"
            columns: ["departamento_id"]
            isOneToOne: false
            referencedRelation: "rh_departamentos"
            referencedColumns: ["id"]
          },
        ]
      }
      rh_onboardings: {
        Row: {
          colaborador_id: string
          created_at: string
          created_by: string
          data_inicio: string
          gerente_id: string | null
          id: string
          status: string
          template_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          colaborador_id: string
          created_at?: string
          created_by: string
          data_inicio?: string
          gerente_id?: string | null
          id?: string
          status?: string
          template_id?: string | null
          updated_at?: string
        }
        Update: {
          colaborador_id?: string
          created_at?: string
          created_by?: string
          data_inicio?: string
          gerente_id?: string | null
          id?: string
          status?: string
          template_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "rh_onboardings_colaborador_id_fkey"
            columns: ["colaborador_id"]
            isOneToOne: false
            referencedRelation: "rh_colaboradores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rh_onboardings_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "rh_onboarding_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      rh_ponto_remoto: {
        Row: {
          created_at: string
          data: string
          entrada: string | null
          id: string
          saida: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          data: string
          entrada?: string | null
          id?: string
          saida?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          data?: string
          entrada?: string | null
          id?: string
          saida?: string | null
          user_id?: string
        }
        Relationships: []
      }
      rh_produtividade: {
        Row: {
          atividades: string
          created_at: string
          data: string
          id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          atividades: string
          created_at?: string
          data: string
          id?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          atividades?: string
          created_at?: string
          data?: string
          id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      rh_sync_runs: {
        Row: {
          atualizados: number
          created_at: string
          detalhes: Json | null
          erros: number
          finished_at: string | null
          fonte: string
          id: string
          importados: number
          mensagem: string | null
          started_at: string
          status: string
          total_advbox: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          atualizados?: number
          created_at?: string
          detalhes?: Json | null
          erros?: number
          finished_at?: string | null
          fonte?: string
          id?: string
          importados?: number
          mensagem?: string | null
          started_at?: string
          status?: string
          total_advbox?: number
          updated_at?: string
        }
        Update: {
          atualizados?: number
          created_at?: string
          detalhes?: Json | null
          erros?: number
          finished_at?: string | null
          fonte?: string
          id?: string
          importados?: number
          mensagem?: string | null
          started_at?: string
          status?: string
          total_advbox?: number
          updated_at?: string
        }
        Relationships: []
      }
      rh_trilha_cursos: {
        Row: {
          created_at: string
          curso_id: string
          id: string
          ordem: number | null
          trilha_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          curso_id: string
          id?: string
          ordem?: number | null
          trilha_id: string
        }
        Update: {
          created_at?: string
          curso_id?: string
          id?: string
          ordem?: number | null
          trilha_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rh_trilha_cursos_curso_id_fkey"
            columns: ["curso_id"]
            isOneToOne: false
            referencedRelation: "rh_cursos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rh_trilha_cursos_trilha_id_fkey"
            columns: ["trilha_id"]
            isOneToOne: false
            referencedRelation: "rh_trilhas"
            referencedColumns: ["id"]
          },
        ]
      }
      rh_trilhas: {
        Row: {
          created_at: string
          created_by: string
          departamento_id: string | null
          descricao: string | null
          id: string
          nome: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          departamento_id?: string | null
          descricao?: string | null
          id?: string
          nome: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          departamento_id?: string | null
          descricao?: string | null
          id?: string
          nome?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "rh_trilhas_departamento_id_fkey"
            columns: ["departamento_id"]
            isOneToOne: false
            referencedRelation: "rh_departamentos"
            referencedColumns: ["id"]
          },
        ]
      }
      rh_vagas: {
        Row: {
          created_at: string
          created_by: string
          data_limite: string | null
          departamento_id: string | null
          descricao: string | null
          faixa_salarial: string | null
          id: string
          perguntas_customizadas: Json | null
          requisitos: string | null
          responsabilidades: string | null
          status: string
          tipo_contrato: string | null
          titulo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          data_limite?: string | null
          departamento_id?: string | null
          descricao?: string | null
          faixa_salarial?: string | null
          id?: string
          perguntas_customizadas?: Json | null
          requisitos?: string | null
          responsabilidades?: string | null
          status?: string
          tipo_contrato?: string | null
          titulo: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          data_limite?: string | null
          departamento_id?: string | null
          descricao?: string | null
          faixa_salarial?: string | null
          id?: string
          perguntas_customizadas?: Json | null
          requisitos?: string | null
          responsabilidades?: string | null
          status?: string
          tipo_contrato?: string | null
          titulo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "rh_vagas_departamento_id_fkey"
            columns: ["departamento_id"]
            isOneToOne: false
            referencedRelation: "rh_departamentos"
            referencedColumns: ["id"]
          },
        ]
      }
      rpv_observacoes: {
        Row: {
          created_at: string
          created_by: string
          id: string
          rpv_id: string
          texto: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          id?: string
          rpv_id: string
          texto: string
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          rpv_id?: string
          texto?: string
        }
        Relationships: [
          {
            foreignKeyName: "rpv_observacoes_rpv_id_fkey"
            columns: ["rpv_id"]
            isOneToOne: false
            referencedRelation: "rpvs"
            referencedColumns: ["id"]
          },
        ]
      }
      rpvs: {
        Row: {
          created_at: string
          created_by: string
          data_expedicao: string | null
          data_prevista_pagamento: string | null
          fase: string
          id: string
          nome_cliente: string
          numero_processo: string
          responsavel_interno: string | null
          situacao: string
          tipo_acao: string
          updated_at: string
          valor: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          data_expedicao?: string | null
          data_prevista_pagamento?: string | null
          fase?: string
          id?: string
          nome_cliente: string
          numero_processo: string
          responsavel_interno?: string | null
          situacao?: string
          tipo_acao?: string
          updated_at?: string
          valor?: number
        }
        Update: {
          created_at?: string
          created_by?: string
          data_expedicao?: string | null
          data_prevista_pagamento?: string | null
          fase?: string
          id?: string
          nome_cliente?: string
          numero_processo?: string
          responsavel_interno?: string | null
          situacao?: string
          tipo_acao?: string
          updated_at?: string
          valor?: number
        }
        Relationships: []
      }
      salas_reuniao: {
        Row: {
          ativo: boolean
          capacidade: number
          created_at: string
          id: string
          localizacao: string | null
          nome: string
          recursos: string[] | null
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          capacidade?: number
          created_at?: string
          id?: string
          localizacao?: string | null
          nome: string
          recursos?: string[] | null
        }
        Update: {
          ativo?: boolean
          capacidade?: number
          created_at?: string
          id?: string
          localizacao?: string | null
          nome?: string
          recursos?: string[] | null
        }
        Relationships: []
      }
      satisfacao_respostas: {
        Row: {
          area_juridica: string
          como_conheceu: string
          created_at: string
          id: string
          motivos: string[]
          nome_cliente: string | null
          nota_atendimento: number
          nota_comunicacao: number
          nota_geral: number
          nota_indicaria: number
          quem_indicou: string | null
          sugestoes: string | null
        }
        ComputedFields: never
        Insert: {
          area_juridica: string
          como_conheceu: string
          created_at?: string
          id?: string
          motivos?: string[]
          nome_cliente?: string | null
          nota_atendimento: number
          nota_comunicacao: number
          nota_geral: number
          nota_indicaria: number
          quem_indicou?: string | null
          sugestoes?: string | null
        }
        Update: {
          area_juridica?: string
          como_conheceu?: string
          created_at?: string
          id?: string
          motivos?: string[]
          nome_cliente?: string | null
          nota_atendimento?: number
          nota_comunicacao?: number
          nota_geral?: number
          nota_indicaria?: number
          quem_indicou?: string | null
          sugestoes?: string | null
        }
        Relationships: []
      }
      scheduled_messages: {
        Row: {
          content: string
          conversation_id: string
          created_at: string
          error_message: string | null
          id: string
          scheduled_at: string
          sent_at: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          conversation_id: string
          created_at?: string
          error_message?: string | null
          id?: string
          scheduled_at: string
          sent_at?: string | null
          status?: string
          user_id: string
        }
        Update: {
          content?: string
          conversation_id?: string
          created_at?: string
          error_message?: string | null
          id?: string
          scheduled_at?: string
          sent_at?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "scheduled_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "commercial_wa_conversations"
            referencedColumns: ["lead_id"]
          },
          {
            foreignKeyName: "scheduled_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "commercial_wa_messages"
            referencedColumns: ["lead_id"]
          },
          {
            foreignKeyName: "scheduled_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      sentencas: {
        Row: {
          area: string
          cliente_advbox_id: number | null
          cliente_nome: string
          comarca: string
          created_at: string
          created_by: string
          cumprimento: NonNullable<Json>
          custas: number
          data_intimacao: string | null
          data_publicacao: string | null
          data_sentenca: string | null
          honorarios: number
          id: string
          lawsuit_advbox_id: number | null
          magistrado: string
          numero_processo: string
          obrigacoes: string
          observacoes: string
          parte_contraria: string
          processo_local_id: string | null
          responsavel_id: string | null
          responsavel_nome: string
          restrita: boolean
          resultado: string
          resumo: string
          tipo_acao: string
          tipo_decisao: string
          tribunal: string
          updated_at: string
          validacao: boolean
          valor_condenacao: number
          vara: string
        }
        ComputedFields: never
        Insert: {
          area?: string
          cliente_advbox_id?: number | null
          cliente_nome?: string
          comarca?: string
          created_at?: string
          created_by?: string
          cumprimento?: NonNullable<Json>
          custas?: number
          data_intimacao?: string | null
          data_publicacao?: string | null
          data_sentenca?: string | null
          honorarios?: number
          id?: string
          lawsuit_advbox_id?: number | null
          magistrado?: string
          numero_processo?: string
          obrigacoes?: string
          observacoes?: string
          parte_contraria?: string
          processo_local_id?: string | null
          responsavel_id?: string | null
          responsavel_nome?: string
          restrita?: boolean
          resultado?: string
          resumo?: string
          tipo_acao?: string
          tipo_decisao?: string
          tribunal?: string
          updated_at?: string
          validacao?: boolean
          valor_condenacao?: number
          vara?: string
        }
        Update: {
          area?: string
          cliente_advbox_id?: number | null
          cliente_nome?: string
          comarca?: string
          created_at?: string
          created_by?: string
          cumprimento?: NonNullable<Json>
          custas?: number
          data_intimacao?: string | null
          data_publicacao?: string | null
          data_sentenca?: string | null
          honorarios?: number
          id?: string
          lawsuit_advbox_id?: number | null
          magistrado?: string
          numero_processo?: string
          obrigacoes?: string
          observacoes?: string
          parte_contraria?: string
          processo_local_id?: string | null
          responsavel_id?: string | null
          responsavel_nome?: string
          restrita?: boolean
          resultado?: string
          resumo?: string
          tipo_acao?: string
          tipo_decisao?: string
          tribunal?: string
          updated_at?: string
          validacao?: boolean
          valor_condenacao?: number
          vara?: string
        }
        Relationships: [
          {
            foreignKeyName: "sentencas_cliente_advbox_id_fkey"
            columns: ["cliente_advbox_id"]
            isOneToOne: false
            referencedRelation: "advbox_clients"
            referencedColumns: ["advbox_id"]
          },
          {
            foreignKeyName: "sentencas_cliente_advbox_id_fkey"
            columns: ["cliente_advbox_id"]
            isOneToOne: false
            referencedRelation: "v_portal_diagnostico"
            referencedColumns: ["advbox_client_id"]
          },
          {
            foreignKeyName: "sentencas_lawsuit_advbox_id_fkey"
            columns: ["lawsuit_advbox_id"]
            isOneToOne: false
            referencedRelation: "advbox_lawsuits"
            referencedColumns: ["advbox_id"]
          },
          {
            foreignKeyName: "sentencas_processo_local_id_fkey"
            columns: ["processo_local_id"]
            isOneToOne: false
            referencedRelation: "processos"
            referencedColumns: ["id"]
          },
        ]
      }
      sentencas_acessos: {
        Row: {
          sentenca_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          sentenca_id: string
          user_id: string
        }
        Update: {
          sentenca_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sentencas_acessos_sentenca_id_fkey"
            columns: ["sentenca_id"]
            isOneToOne: false
            referencedRelation: "sentencas"
            referencedColumns: ["id"]
          },
        ]
      }
      sentencas_alertas: {
        Row: {
          chave: string
          created_at: string
          sentenca_id: string
          tipo: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          chave: string
          created_at?: string
          sentenca_id: string
          tipo: string
          user_id: string
        }
        Update: {
          chave?: string
          created_at?: string
          sentenca_id?: string
          tipo?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sentencas_alertas_sentenca_id_fkey"
            columns: ["sentenca_id"]
            isOneToOne: false
            referencedRelation: "sentencas"
            referencedColumns: ["id"]
          },
        ]
      }
      sentencas_analises: {
        Row: {
          conteudo: string
          created_at: string
          created_by: string
          documento_hash: string | null
          documento_id: string
          id: string
          modelo: string
          sentenca_id: string
        }
        ComputedFields: never
        Insert: {
          conteudo: string
          created_at?: string
          created_by?: string
          documento_hash?: string | null
          documento_id: string
          id?: string
          modelo?: string
          sentenca_id: string
        }
        Update: {
          conteudo?: string
          created_at?: string
          created_by?: string
          documento_hash?: string | null
          documento_id?: string
          id?: string
          modelo?: string
          sentenca_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sentencas_analises_documento_id_fkey"
            columns: ["documento_id"]
            isOneToOne: false
            referencedRelation: "sentencas_documentos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sentencas_analises_sentenca_id_fkey"
            columns: ["sentenca_id"]
            isOneToOne: false
            referencedRelation: "sentencas"
            referencedColumns: ["id"]
          },
        ]
      }
      sentencas_documentos: {
        Row: {
          created_at: string
          created_by: string
          id: string
          mime: string
          nome: string
          sentenca_id: string
          storage_path: string
          tamanho: number
          tipo: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string
          id?: string
          mime: string
          nome: string
          sentenca_id: string
          storage_path: string
          tamanho?: number
          tipo?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          mime?: string
          nome?: string
          sentenca_id?: string
          storage_path?: string
          tamanho?: number
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "sentencas_documentos_sentenca_id_fkey"
            columns: ["sentenca_id"]
            isOneToOne: false
            referencedRelation: "sentencas"
            referencedColumns: ["id"]
          },
        ]
      }
      sentencas_financeiro: {
        Row: {
          created_at: string
          created_by: string
          lancamento_id: string
          sentenca_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string
          lancamento_id: string
          sentenca_id: string
        }
        Update: {
          created_at?: string
          created_by?: string
          lancamento_id?: string
          sentenca_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sentencas_financeiro_lancamento_id_fkey"
            columns: ["lancamento_id"]
            isOneToOne: false
            referencedRelation: "fin_lancamentos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sentencas_financeiro_lancamento_id_fkey"
            columns: ["lancamento_id"]
            isOneToOne: false
            referencedRelation: "v_fin_cobrancas_problematicas"
            referencedColumns: ["lancamento_id"]
          },
          {
            foreignKeyName: "sentencas_financeiro_sentenca_id_fkey"
            columns: ["sentenca_id"]
            isOneToOne: false
            referencedRelation: "sentencas"
            referencedColumns: ["id"]
          },
        ]
      }
      sentencas_historico: {
        Row: {
          acao: string
          autor_id: string | null
          created_at: string
          dados: NonNullable<Json>
          id: string
          sentenca_id: string
        }
        ComputedFields: never
        Insert: {
          acao: string
          autor_id?: string | null
          created_at?: string
          dados?: NonNullable<Json>
          id?: string
          sentenca_id: string
        }
        Update: {
          acao?: string
          autor_id?: string | null
          created_at?: string
          dados?: NonNullable<Json>
          id?: string
          sentenca_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sentencas_historico_sentenca_id_fkey"
            columns: ["sentenca_id"]
            isOneToOne: false
            referencedRelation: "sentencas"
            referencedColumns: ["id"]
          },
        ]
      }
      sentencas_ia_estado: {
        Row: {
          bloqueado: boolean
          id: string
          motivo: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bloqueado?: boolean
          id?: string
          motivo?: string | null
          updated_at?: string
        }
        Update: {
          bloqueado?: boolean
          id?: string
          motivo?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      sentencas_recursos: {
        Row: {
          conferido: boolean
          created_at: string
          data_intimacao: string | null
          data_protocolo: string | null
          fundamento: string
          id: string
          prazo_dias: number | null
          responsavel_id: string | null
          sentenca_id: string
          status: string
          tipo: string
          updated_at: string
          vencimento: string | null
        }
        ComputedFields: never
        Insert: {
          conferido?: boolean
          created_at?: string
          data_intimacao?: string | null
          data_protocolo?: string | null
          fundamento?: string
          id?: string
          prazo_dias?: number | null
          responsavel_id?: string | null
          sentenca_id: string
          status?: string
          tipo?: string
          updated_at?: string
          vencimento?: string | null
        }
        Update: {
          conferido?: boolean
          created_at?: string
          data_intimacao?: string | null
          data_protocolo?: string | null
          fundamento?: string
          id?: string
          prazo_dias?: number | null
          responsavel_id?: string | null
          sentenca_id?: string
          status?: string
          tipo?: string
          updated_at?: string
          vencimento?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sentencas_recursos_sentenca_id_fkey"
            columns: ["sentenca_id"]
            isOneToOne: false
            referencedRelation: "sentencas"
            referencedColumns: ["id"]
          },
        ]
      }
      sgp_config: {
        Row: {
          api_token: string | null
          api_url: string | null
          ativo: boolean | null
          created_at: string
          created_by: string
          erro_mensagem: string | null
          id: string
          intervalo_sincronizacao: number | null
          sgp_nome: string
          status_sincronizacao: string | null
          ultima_sincronizacao: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          api_token?: string | null
          api_url?: string | null
          ativo?: boolean | null
          created_at?: string
          created_by: string
          erro_mensagem?: string | null
          id?: string
          intervalo_sincronizacao?: number | null
          sgp_nome?: string
          status_sincronizacao?: string | null
          ultima_sincronizacao?: string | null
          updated_at?: string
        }
        Update: {
          api_token?: string | null
          api_url?: string | null
          ativo?: boolean | null
          created_at?: string
          created_by?: string
          erro_mensagem?: string | null
          id?: string
          intervalo_sincronizacao?: number | null
          sgp_nome?: string
          status_sincronizacao?: string | null
          ultima_sincronizacao?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      social_contas: {
        Row: {
          config: Json | null
          created_at: string
          created_by: string
          id: string
          nome_conta: string
          plataforma: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          config?: Json | null
          created_at?: string
          created_by: string
          id?: string
          nome_conta: string
          plataforma: string
          status?: string
          updated_at?: string
        }
        Update: {
          config?: Json | null
          created_at?: string
          created_by?: string
          id?: string
          nome_conta?: string
          plataforma?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      social_mencoes: {
        Row: {
          autor: string
          conteudo: string
          created_at: string
          data_mencao: string
          id: string
          lead_convertido: boolean | null
          plataforma: string
          status: string
          url: string | null
        }
        ComputedFields: never
        Insert: {
          autor: string
          conteudo: string
          created_at?: string
          data_mencao?: string
          id?: string
          lead_convertido?: boolean | null
          plataforma: string
          status?: string
          url?: string | null
        }
        Update: {
          autor?: string
          conteudo?: string
          created_at?: string
          data_mencao?: string
          id?: string
          lead_convertido?: boolean | null
          plataforma?: string
          status?: string
          url?: string | null
        }
        Relationships: []
      }
      social_posts: {
        Row: {
          conta_id: string | null
          conteudo: string
          created_at: string
          created_by: string
          data_agendamento: string | null
          id: string
          midia_url: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          conta_id?: string | null
          conteudo: string
          created_at?: string
          created_by: string
          data_agendamento?: string | null
          id?: string
          midia_url?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          conta_id?: string | null
          conteudo?: string
          created_at?: string
          created_by?: string
          data_agendamento?: string | null
          id?: string
          midia_url?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "social_posts_conta_id_fkey"
            columns: ["conta_id"]
            isOneToOne: false
            referencedRelation: "social_contas"
            referencedColumns: ["id"]
          },
        ]
      }
      solicitacoes_admin: {
        Row: {
          assunto: string
          created_at: string
          descricao: string | null
          id: string
          responsavel_id: string | null
          solicitante_id: string
          status: string
          tipo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assunto: string
          created_at?: string
          descricao?: string | null
          id?: string
          responsavel_id?: string | null
          solicitante_id: string
          status?: string
          tipo: string
          updated_at?: string
        }
        Update: {
          assunto?: string
          created_at?: string
          descricao?: string | null
          id?: string
          responsavel_id?: string | null
          solicitante_id?: string
          status?: string
          tipo?: string
          updated_at?: string
        }
        Relationships: []
      }
      solicitacoes_comentarios: {
        Row: {
          autor_id: string
          conteudo: string
          created_at: string
          id: string
          solicitacao_id: string
        }
        ComputedFields: never
        Insert: {
          autor_id: string
          conteudo: string
          created_at?: string
          id?: string
          solicitacao_id: string
        }
        Update: {
          autor_id?: string
          conteudo?: string
          created_at?: string
          id?: string
          solicitacao_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "solicitacoes_comentarios_solicitacao_id_fkey"
            columns: ["solicitacao_id"]
            isOneToOne: false
            referencedRelation: "solicitacoes_admin"
            referencedColumns: ["id"]
          },
        ]
      }
      substabelecimentos: {
        Row: {
          cliente_id: string | null
          cliente_nome: string | null
          comarca: string | null
          created_at: string
          created_by: string
          data_revogacao: string | null
          id: string
          numero_processo: string | null
          poderes_especificos: string | null
          status: string
          substabelecente_nome: string
          substabelecente_oab: string
          substabelecido_nome: string
          substabelecido_oab: string
          tipo: string
          updated_at: string
          vara: string | null
        }
        ComputedFields: never
        Insert: {
          cliente_id?: string | null
          cliente_nome?: string | null
          comarca?: string | null
          created_at?: string
          created_by: string
          data_revogacao?: string | null
          id?: string
          numero_processo?: string | null
          poderes_especificos?: string | null
          status?: string
          substabelecente_nome: string
          substabelecente_oab: string
          substabelecido_nome: string
          substabelecido_oab: string
          tipo?: string
          updated_at?: string
          vara?: string | null
        }
        Update: {
          cliente_id?: string | null
          cliente_nome?: string | null
          comarca?: string | null
          created_at?: string
          created_by?: string
          data_revogacao?: string | null
          id?: string
          numero_processo?: string | null
          poderes_especificos?: string | null
          status?: string
          substabelecente_nome?: string
          substabelecente_oab?: string
          substabelecido_nome?: string
          substabelecido_oab?: string
          tipo?: string
          updated_at?: string
          vara?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "substabelecimentos_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "crm_clientes"
            referencedColumns: ["id"]
          },
        ]
      }
      system_integrations: {
        Row: {
          access_token: string | null
          connected_by_user_id: string | null
          connected_email: string | null
          created_at: string
          expires_at: string | null
          folder_id: string | null
          id: string
          provider: string
          refresh_token: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          access_token?: string | null
          connected_by_user_id?: string | null
          connected_email?: string | null
          created_at?: string
          expires_at?: string | null
          folder_id?: string | null
          id?: string
          provider: string
          refresh_token?: string | null
          updated_at?: string
        }
        Update: {
          access_token?: string | null
          connected_by_user_id?: string | null
          connected_email?: string | null
          created_at?: string
          expires_at?: string | null
          folder_id?: string | null
          id?: string
          provider?: string
          refresh_token?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      system_modules: {
        Row: {
          enabled: boolean
          id: string
          label: string
          module_key: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          enabled?: boolean
          id?: string
          label: string
          module_key: string
          updated_at?: string | null
        }
        Update: {
          enabled?: boolean
          id?: string
          label?: string
          module_key?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      system_settings: {
        Row: {
          id: string
          key: string
          updated_at: string | null
          updated_by: string | null
          value: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          key: string
          updated_at?: string | null
          updated_by?: string | null
          value: string
        }
        Update: {
          id?: string
          key?: string
          updated_at?: string | null
          updated_by?: string | null
          value?: string
        }
        Relationships: []
      }
      tactiq_clients: {
        Row: {
          client_id: string
          created_at: string
          redirect_uri: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          redirect_uri: string
        }
        Update: {
          client_id?: string
          created_at?: string
          redirect_uri?: string
        }
        Relationships: []
      }
      tactiq_connection: {
        Row: {
          access_token: string | null
          client_id: string
          connected_at: string | null
          connected_by: string | null
          expires_at: string | null
          id: string
          plano_transcricao: boolean | null
          redirect_uri: string
          refresh_token: string | null
          scope: string | null
          ultimo_erro: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          access_token?: string | null
          client_id: string
          connected_at?: string | null
          connected_by?: string | null
          expires_at?: string | null
          id?: string
          plano_transcricao?: boolean | null
          redirect_uri: string
          refresh_token?: string | null
          scope?: string | null
          ultimo_erro?: string | null
          updated_at?: string | null
        }
        Update: {
          access_token?: string | null
          client_id?: string
          connected_at?: string | null
          connected_by?: string | null
          expires_at?: string | null
          id?: string
          plano_transcricao?: boolean | null
          redirect_uri?: string
          refresh_token?: string | null
          scope?: string | null
          ultimo_erro?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      tactiq_meetings: {
        Row: {
          ata_id: string | null
          cliente_advbox_id: number | null
          cliente_nome: string | null
          data_reuniao: string | null
          duracao_segundos: number | null
          id: string
          imported_at: string
          link: string | null
          participantes: NonNullable<Json>
          processo: string | null
          raw: Json | null
          resumo: string | null
          tactiq_id: string
          tem_transcricao: boolean
          titulo: string
          transcricao_original: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ata_id?: string | null
          cliente_advbox_id?: number | null
          cliente_nome?: string | null
          data_reuniao?: string | null
          duracao_segundos?: number | null
          id?: string
          imported_at?: string
          link?: string | null
          participantes?: NonNullable<Json>
          processo?: string | null
          raw?: Json | null
          resumo?: string | null
          tactiq_id: string
          tem_transcricao?: boolean
          titulo?: string
          transcricao_original?: string | null
          updated_at?: string
        }
        Update: {
          ata_id?: string | null
          cliente_advbox_id?: number | null
          cliente_nome?: string | null
          data_reuniao?: string | null
          duracao_segundos?: number | null
          id?: string
          imported_at?: string
          link?: string | null
          participantes?: NonNullable<Json>
          processo?: string | null
          raw?: Json | null
          resumo?: string | null
          tactiq_id?: string
          tem_transcricao?: boolean
          titulo?: string
          transcricao_original?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      tactiq_oauth_states: {
        Row: {
          client_id: string
          code_verifier: string
          created_at: string
          redirect_uri: string
          state: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          code_verifier: string
          created_at?: string
          redirect_uri: string
          state: string
          user_id: string
        }
        Update: {
          client_id?: string
          code_verifier?: string
          created_at?: string
          redirect_uri?: string
          state?: string
          user_id?: string
        }
        Relationships: []
      }
      tactiq_sync_runs: {
        Row: {
          atualizadas: number
          encontradas: number
          erros: number
          finished_at: string | null
          id: string
          iniciado_por: string | null
          mensagem: string | null
          modo: string
          novas: number
          started_at: string
          status: string
        }
        ComputedFields: never
        Insert: {
          atualizadas?: number
          encontradas?: number
          erros?: number
          finished_at?: string | null
          id?: string
          iniciado_por?: string | null
          mensagem?: string | null
          modo?: string
          novas?: number
          started_at?: string
          status?: string
        }
        Update: {
          atualizadas?: number
          encontradas?: number
          erros?: number
          finished_at?: string | null
          id?: string
          iniciado_por?: string | null
          mensagem?: string | null
          modo?: string
          novas?: number
          started_at?: string
          status?: string
        }
        Relationships: []
      }
      tarefa_checklist: {
        Row: {
          concluido: boolean
          created_at: string
          id: string
          ordem: number | null
          tarefa_id: string
          texto: string
        }
        ComputedFields: never
        Insert: {
          concluido?: boolean
          created_at?: string
          id?: string
          ordem?: number | null
          tarefa_id: string
          texto: string
        }
        Update: {
          concluido?: boolean
          created_at?: string
          id?: string
          ordem?: number | null
          tarefa_id?: string
          texto?: string
        }
        Relationships: [
          {
            foreignKeyName: "tarefa_checklist_tarefa_id_fkey"
            columns: ["tarefa_id"]
            isOneToOne: false
            referencedRelation: "projeto_tarefas"
            referencedColumns: ["id"]
          },
        ]
      }
      tarefa_dependencias: {
        Row: {
          created_at: string
          depende_de_id: string
          id: string
          tarefa_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          depende_de_id: string
          id?: string
          tarefa_id: string
        }
        Update: {
          created_at?: string
          depende_de_id?: string
          id?: string
          tarefa_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tarefa_dependencias_depende_de_id_fkey"
            columns: ["depende_de_id"]
            isOneToOne: false
            referencedRelation: "projeto_tarefas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tarefa_dependencias_tarefa_id_fkey"
            columns: ["tarefa_id"]
            isOneToOne: false
            referencedRelation: "projeto_tarefas"
            referencedColumns: ["id"]
          },
        ]
      }
      tarefas_avisos_config: {
        Row: {
          ativo: boolean
          atualizado_em: string
          atualizado_por: string | null
          aviso_amanha: boolean
          aviso_atrasada: boolean
          aviso_gestor: boolean
          aviso_hoje: boolean
          aviso_nova: boolean
          aviso_semanal: boolean
          gestor_destino: string
          gestor_grupo_id: string | null
          gestor_grupo_nome: string | null
          hora_gestor: string
          hora_manha: string
          hora_tarde: string
          ia_no_resumo: boolean
          id: number
          ignorar_sem_prazo: boolean
          link_intranet: string
          modo_teste: boolean
          novas_desde: string | null
          novas_fim: string
          novas_inicio: string
          telefone_teste: string | null
          tipos_ignorados: string[]
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          atualizado_em?: string
          atualizado_por?: string | null
          aviso_amanha?: boolean
          aviso_atrasada?: boolean
          aviso_gestor?: boolean
          aviso_hoje?: boolean
          aviso_nova?: boolean
          aviso_semanal?: boolean
          gestor_destino?: string
          gestor_grupo_id?: string | null
          gestor_grupo_nome?: string | null
          hora_gestor?: string
          hora_manha?: string
          hora_tarde?: string
          ia_no_resumo?: boolean
          id?: number
          ignorar_sem_prazo?: boolean
          link_intranet?: string
          modo_teste?: boolean
          novas_desde?: string | null
          novas_fim?: string
          novas_inicio?: string
          telefone_teste?: string | null
          tipos_ignorados?: string[]
        }
        Update: {
          ativo?: boolean
          atualizado_em?: string
          atualizado_por?: string | null
          aviso_amanha?: boolean
          aviso_atrasada?: boolean
          aviso_gestor?: boolean
          aviso_hoje?: boolean
          aviso_nova?: boolean
          aviso_semanal?: boolean
          gestor_destino?: string
          gestor_grupo_id?: string | null
          gestor_grupo_nome?: string | null
          hora_gestor?: string
          hora_manha?: string
          hora_tarde?: string
          ia_no_resumo?: boolean
          id?: number
          ignorar_sem_prazo?: boolean
          link_intranet?: string
          modo_teste?: boolean
          novas_desde?: string | null
          novas_fim?: string
          novas_inicio?: string
          telefone_teste?: string | null
          tipos_ignorados?: string[]
        }
        Relationships: []
      }
      tarefas_cron_token: {
        Row: {
          criado_em: string
          id: number
          token: string
        }
        ComputedFields: never
        Insert: {
          criado_em?: string
          id?: number
          token?: string
        }
        Update: {
          criado_em?: string
          id?: number
          token?: string
        }
        Relationships: []
      }
      tarefas_feriados: {
        Row: {
          data: string
          descricao: string
        }
        ComputedFields: never
        Insert: {
          data: string
          descricao?: string
        }
        Update: {
          data?: string
          descricao?: string
        }
        Relationships: []
      }
      tarefas_historico: {
        Row: {
          advbox_post_id: number
          created_at: string | null
          descricao: string | null
          id: string
          tipo_evento: string
          usuario_id: string | null
        }
        ComputedFields: never
        Insert: {
          advbox_post_id: number
          created_at?: string | null
          descricao?: string | null
          id?: string
          tipo_evento: string
          usuario_id?: string | null
        }
        Update: {
          advbox_post_id?: number
          created_at?: string | null
          descricao?: string | null
          id?: string
          tipo_evento?: string
          usuario_id?: string | null
        }
        Relationships: []
      }
      tarefas_ia_config: {
        Row: {
          atualizacao_fim: string
          atualizacao_inicio: string
          atualizacao_intervalo_h: number
          atualizado_em: string
          atualizado_por: string | null
          automatico: boolean
          enviar_fechamento: boolean
          enviar_gestao: boolean
          enviar_plano: boolean
          enviar_semanal: boolean
          enviar_whatsapp: boolean
          hora_fechamento: string
          hora_plano: string
          hora_semanal: string
          id: number
          limite_diario: number
          link_intranet: string
          modelo: string
          modo_teste: boolean
          telefone_gestao: string | null
          telefone_teste: string | null
        }
        ComputedFields: never
        Insert: {
          atualizacao_fim?: string
          atualizacao_inicio?: string
          atualizacao_intervalo_h?: number
          atualizado_em?: string
          atualizado_por?: string | null
          automatico?: boolean
          enviar_fechamento?: boolean
          enviar_gestao?: boolean
          enviar_plano?: boolean
          enviar_semanal?: boolean
          enviar_whatsapp?: boolean
          hora_fechamento?: string
          hora_plano?: string
          hora_semanal?: string
          id?: number
          limite_diario?: number
          link_intranet?: string
          modelo?: string
          modo_teste?: boolean
          telefone_gestao?: string | null
          telefone_teste?: string | null
        }
        Update: {
          atualizacao_fim?: string
          atualizacao_inicio?: string
          atualizacao_intervalo_h?: number
          atualizado_em?: string
          atualizado_por?: string | null
          automatico?: boolean
          enviar_fechamento?: boolean
          enviar_gestao?: boolean
          enviar_plano?: boolean
          enviar_semanal?: boolean
          enviar_whatsapp?: boolean
          hora_fechamento?: string
          hora_plano?: string
          hora_semanal?: string
          id?: number
          limite_diario?: number
          link_intranet?: string
          modelo?: string
          modo_teste?: boolean
          telefone_gestao?: string | null
          telefone_teste?: string | null
        }
        Relationships: []
      }
      tarefas_ia_retratos: {
        Row: {
          alvo: string
          assinatura: string
          atualizado_em: string
          dia: string
          retrato: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          alvo: string
          assinatura: string
          atualizado_em?: string
          dia: string
          retrato?: NonNullable<Json>
        }
        Update: {
          alvo?: string
          assinatura?: string
          atualizado_em?: string
          dia?: string
          retrato?: NonNullable<Json>
        }
        Relationships: []
      }
      tarefas_ia_uso: {
        Row: {
          colaborador_id: string | null
          criado_em: string
          dia: string
          erro: string | null
          id: string
          modelo: string | null
          ok: boolean
          origem: string
          pergunta: string | null
          tipo: string
          tokens_entrada: number
          tokens_saida: number
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          colaborador_id?: string | null
          criado_em?: string
          dia: string
          erro?: string | null
          id?: string
          modelo?: string | null
          ok?: boolean
          origem?: string
          pergunta?: string | null
          tipo: string
          tokens_entrada?: number
          tokens_saida?: number
          user_id?: string | null
        }
        Update: {
          colaborador_id?: string | null
          criado_em?: string
          dia?: string
          erro?: string | null
          id?: string
          modelo?: string | null
          ok?: boolean
          origem?: string
          pergunta?: string | null
          tipo?: string
          tokens_entrada?: number
          tokens_saida?: number
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tarefas_ia_uso_colaborador_id_fkey"
            columns: ["colaborador_id"]
            isOneToOne: false
            referencedRelation: "colaboradores_advbox"
            referencedColumns: ["id"]
          },
        ]
      }
      tarefas_observacoes: {
        Row: {
          advbox_post_id: number
          created_at: string | null
          id: string
          texto: string
          usuario_id: string | null
        }
        ComputedFields: never
        Insert: {
          advbox_post_id: number
          created_at?: string | null
          id?: string
          texto: string
          usuario_id?: string | null
        }
        Update: {
          advbox_post_id?: number
          created_at?: string | null
          id?: string
          texto?: string
          usuario_id?: string | null
        }
        Relationships: []
      }
      tarefas_processuais: {
        Row: {
          created_at: string
          data_conclusao: string | null
          descricao: string | null
          id: string
          lawsuit_advbox_id: number | null
          prazo: string | null
          prioridade: Database["public"]["Enums"]["prioridade_tarefa"]
          processo_id: string | null
          responsavel_id: string
          sentenca_id: string | null
          sentenca_origem: string | null
          status: Database["public"]["Enums"]["status_tarefa"]
          tipo_tarefa: string | null
          titulo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          data_conclusao?: string | null
          descricao?: string | null
          id?: string
          lawsuit_advbox_id?: number | null
          prazo?: string | null
          prioridade?: Database["public"]["Enums"]["prioridade_tarefa"]
          processo_id?: string | null
          responsavel_id: string
          sentenca_id?: string | null
          sentenca_origem?: string | null
          status?: Database["public"]["Enums"]["status_tarefa"]
          tipo_tarefa?: string | null
          titulo: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          data_conclusao?: string | null
          descricao?: string | null
          id?: string
          lawsuit_advbox_id?: number | null
          prazo?: string | null
          prioridade?: Database["public"]["Enums"]["prioridade_tarefa"]
          processo_id?: string | null
          responsavel_id?: string
          sentenca_id?: string | null
          sentenca_origem?: string | null
          status?: Database["public"]["Enums"]["status_tarefa"]
          tipo_tarefa?: string | null
          titulo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tarefas_processuais_processo_id_fkey"
            columns: ["processo_id"]
            isOneToOne: false
            referencedRelation: "processos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tarefas_processuais_sentenca_id_fkey"
            columns: ["sentenca_id"]
            isOneToOne: false
            referencedRelation: "sentencas"
            referencedColumns: ["id"]
          },
        ]
      }
      tarefas_status_historico: {
        Row: {
          advbox_task_id: string | null
          concluida_em: string | null
          data: string
          id: string
          origem: string | null
          status_anterior: string | null
          status_novo: string | null
          tarefa_id: string
        }
        ComputedFields: never
        Insert: {
          advbox_task_id?: string | null
          concluida_em?: string | null
          data?: string
          id?: string
          origem?: string | null
          status_anterior?: string | null
          status_novo?: string | null
          tarefa_id: string
        }
        Update: {
          advbox_task_id?: string | null
          concluida_em?: string | null
          data?: string
          id?: string
          origem?: string | null
          status_anterior?: string | null
          status_novo?: string | null
          tarefa_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tarefas_status_historico_tarefa_id_fkey"
            columns: ["tarefa_id"]
            isOneToOne: false
            referencedRelation: "advbox_tarefas_cache"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tarefas_status_historico_tarefa_id_fkey"
            columns: ["tarefa_id"]
            isOneToOne: false
            referencedRelation: "tarefas_v"
            referencedColumns: ["id"]
          },
        ]
      }
      tarefas_whatsapp_envios: {
        Row: {
          advbox_post_id: number
          colaborador_id: string | null
          created_at: string | null
          enviado_por: string | null
          erro_envio: string | null
          id: string
          mensagem: string | null
          numero_whatsapp: string | null
          retorno_api: Json | null
          sent_at: string | null
          status_envio: string | null
        }
        ComputedFields: never
        Insert: {
          advbox_post_id: number
          colaborador_id?: string | null
          created_at?: string | null
          enviado_por?: string | null
          erro_envio?: string | null
          id?: string
          mensagem?: string | null
          numero_whatsapp?: string | null
          retorno_api?: Json | null
          sent_at?: string | null
          status_envio?: string | null
        }
        Update: {
          advbox_post_id?: number
          colaborador_id?: string | null
          created_at?: string | null
          enviado_por?: string | null
          erro_envio?: string | null
          id?: string
          mensagem?: string | null
          numero_whatsapp?: string | null
          retorno_api?: Json | null
          sent_at?: string | null
          status_envio?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tarefas_whatsapp_envios_colaborador_id_fkey"
            columns: ["colaborador_id"]
            isOneToOne: false
            referencedRelation: "colaboradores_advbox"
            referencedColumns: ["id"]
          },
        ]
      }
      task_templates: {
        Row: {
          created_at: string
          descricao_tarefa: string | null
          id: string
          ordem: number | null
          prazo_dias: number | null
          tipo_processo: Database["public"]["Enums"]["tipo_processo"]
          tipo_tarefa: string | null
          titulo_tarefa: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          descricao_tarefa?: string | null
          id?: string
          ordem?: number | null
          prazo_dias?: number | null
          tipo_processo: Database["public"]["Enums"]["tipo_processo"]
          tipo_tarefa?: string | null
          titulo_tarefa: string
        }
        Update: {
          created_at?: string
          descricao_tarefa?: string | null
          id?: string
          ordem?: number | null
          prazo_dias?: number | null
          tipo_processo?: Database["public"]["Enums"]["tipo_processo"]
          tipo_tarefa?: string | null
          titulo_tarefa?: string
        }
        Relationships: []
      }
      templates_contratos: {
        Row: {
          ativo: boolean
          campos: NonNullable<Json>
          conteudo_template: string
          created_at: string
          created_by: string
          descricao: string | null
          id: string
          nome: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          campos?: NonNullable<Json>
          conteudo_template?: string
          created_at?: string
          created_by: string
          descricao?: string | null
          id?: string
          nome: string
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          campos?: NonNullable<Json>
          conteudo_template?: string
          created_at?: string
          created_by?: string
          descricao?: string | null
          id?: string
          nome?: string
          updated_at?: string
        }
        Relationships: []
      }
      termos_acordo: {
        Row: {
          clausulas_adicionais: string | null
          condicao_pagamento: string | null
          created_at: string
          created_by: string
          credor_cpf_cnpj: string | null
          credor_nome: string
          data_calculo: string | null
          data_primeiro_vencimento: string | null
          devedor_cpf_cnpj: string | null
          devedor_nome: string
          id: string
          juros_percentual: number | null
          juros_tipo: string | null
          multa_valor: number | null
          num_parcelas: number | null
          status: string
          tipo_termo: string
          updated_at: string
          valor_parcela: number | null
          valor_principal: number
          valor_total: number | null
        }
        ComputedFields: never
        Insert: {
          clausulas_adicionais?: string | null
          condicao_pagamento?: string | null
          created_at?: string
          created_by: string
          credor_cpf_cnpj?: string | null
          credor_nome: string
          data_calculo?: string | null
          data_primeiro_vencimento?: string | null
          devedor_cpf_cnpj?: string | null
          devedor_nome: string
          id?: string
          juros_percentual?: number | null
          juros_tipo?: string | null
          multa_valor?: number | null
          num_parcelas?: number | null
          status?: string
          tipo_termo?: string
          updated_at?: string
          valor_parcela?: number | null
          valor_principal?: number
          valor_total?: number | null
        }
        Update: {
          clausulas_adicionais?: string | null
          condicao_pagamento?: string | null
          created_at?: string
          created_by?: string
          credor_cpf_cnpj?: string | null
          credor_nome?: string
          data_calculo?: string | null
          data_primeiro_vencimento?: string | null
          devedor_cpf_cnpj?: string | null
          devedor_nome?: string
          id?: string
          juros_percentual?: number | null
          juros_tipo?: string | null
          multa_valor?: number | null
          num_parcelas?: number | null
          status?: string
          tipo_termo?: string
          updated_at?: string
          valor_parcela?: number | null
          valor_principal?: number
          valor_total?: number | null
        }
        Relationships: []
      }
      timesheet_registros: {
        Row: {
          cliente_id: string | null
          created_at: string
          data: string
          descricao: string
          hora_fim: string
          hora_inicio: string
          horas_calculadas: number | null
          id: string
          processo_id: string | null
          updated_at: string
          user_id: string
          valor_hora: number | null
        }
        ComputedFields: never
        Insert: {
          cliente_id?: string | null
          created_at?: string
          data?: string
          descricao: string
          hora_fim: string
          hora_inicio: string
          horas_calculadas?: never
          id?: string
          processo_id?: string | null
          updated_at?: string
          user_id: string
          valor_hora?: number | null
        }
        Update: {
          cliente_id?: string | null
          created_at?: string
          data?: string
          descricao?: string
          hora_fim?: string
          hora_inicio?: string
          horas_calculadas?: never
          id?: string
          processo_id?: string | null
          updated_at?: string
          user_id?: string
          valor_hora?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "timesheet_registros_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "crm_clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "timesheet_registros_processo_id_fkey"
            columns: ["processo_id"]
            isOneToOne: false
            referencedRelation: "processos"
            referencedColumns: ["id"]
          },
        ]
      }
      totp_secrets: {
        Row: {
          added_by: string
          algorithm: string
          created_at: string
          digits: number
          id: string
          issuer: string | null
          name: string
          period: number
          secret: string
        }
        ComputedFields: never
        Insert: {
          added_by: string
          algorithm?: string
          created_at?: string
          digits?: number
          id?: string
          issuer?: string | null
          name: string
          period?: number
          secret: string
        }
        Update: {
          added_by?: string
          algorithm?: string
          created_at?: string
          digits?: number
          id?: string
          issuer?: string | null
          name?: string
          period?: number
          secret?: string
        }
        Relationships: []
      }
      transcricao_jobs: {
        Row: {
          arquivo_formato: string | null
          arquivo_nome: string
          arquivo_path: string | null
          arquivo_tamanho: number | null
          cancelado: boolean
          concluido_at: string | null
          concorrencia: number
          corte_concluido_at: string | null
          corte_iniciado_at: string | null
          corte_lease_ate: string | null
          corte_tentativas: number
          corte_worker: string | null
          created_at: string
          duracao_segundos: number | null
          erro: string | null
          etapa_msg: string | null
          fase: string | null
          historico_id: string | null
          id: string
          instrucoes: string | null
          mime: string | null
          modelo: string | null
          origem: string
          overlap_segundos: number
          parte_atual: number
          partes: NonNullable<Json>
          pausado: boolean
          processador: string
          progresso: number
          segmento_segundos: number | null
          status: string
          tem_audio: boolean | null
          tempos: NonNullable<Json>
          tentativas: number
          timestamps_modo: string
          total_partes: number
          transcricao: string | null
          transcricao_literal: string | null
          transcricao_revisada: string | null
          updated_at: string
          upload_bytes: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          arquivo_formato?: string | null
          arquivo_nome: string
          arquivo_path?: string | null
          arquivo_tamanho?: number | null
          cancelado?: boolean
          concluido_at?: string | null
          concorrencia?: number
          corte_concluido_at?: string | null
          corte_iniciado_at?: string | null
          corte_lease_ate?: string | null
          corte_tentativas?: number
          corte_worker?: string | null
          created_at?: string
          duracao_segundos?: number | null
          erro?: string | null
          etapa_msg?: string | null
          fase?: string | null
          historico_id?: string | null
          id?: string
          instrucoes?: string | null
          mime?: string | null
          modelo?: string | null
          origem?: string
          overlap_segundos?: number
          parte_atual?: number
          partes?: NonNullable<Json>
          pausado?: boolean
          processador?: string
          progresso?: number
          segmento_segundos?: number | null
          status?: string
          tem_audio?: boolean | null
          tempos?: NonNullable<Json>
          tentativas?: number
          timestamps_modo?: string
          total_partes?: number
          transcricao?: string | null
          transcricao_literal?: string | null
          transcricao_revisada?: string | null
          updated_at?: string
          upload_bytes?: number | null
          user_id: string
        }
        Update: {
          arquivo_formato?: string | null
          arquivo_nome?: string
          arquivo_path?: string | null
          arquivo_tamanho?: number | null
          cancelado?: boolean
          concluido_at?: string | null
          concorrencia?: number
          corte_concluido_at?: string | null
          corte_iniciado_at?: string | null
          corte_lease_ate?: string | null
          corte_tentativas?: number
          corte_worker?: string | null
          created_at?: string
          duracao_segundos?: number | null
          erro?: string | null
          etapa_msg?: string | null
          fase?: string | null
          historico_id?: string | null
          id?: string
          instrucoes?: string | null
          mime?: string | null
          modelo?: string | null
          origem?: string
          overlap_segundos?: number
          parte_atual?: number
          partes?: NonNullable<Json>
          pausado?: boolean
          processador?: string
          progresso?: number
          segmento_segundos?: number | null
          status?: string
          tem_audio?: boolean | null
          tempos?: NonNullable<Json>
          tentativas?: number
          timestamps_modo?: string
          total_partes?: number
          transcricao?: string | null
          transcricao_literal?: string | null
          transcricao_revisada?: string | null
          updated_at?: string
          upload_bytes?: number | null
          user_id?: string
        }
        Relationships: []
      }
      transcricao_media_workers: {
        Row: {
          info: Json | null
          job_atual: string | null
          ultimo_sinal: string
          versao: string | null
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          info?: Json | null
          job_atual?: string | null
          ultimo_sinal?: string
          versao?: string | null
          worker_id: string
        }
        Update: {
          info?: Json | null
          job_atual?: string | null
          ultimo_sinal?: string
          versao?: string | null
          worker_id?: string
        }
        Relationships: []
      }
      transcricao_partes: {
        Row: {
          concluido_at: string | null
          created_at: string
          erro: string | null
          fim_segundos: number | null
          id: string
          indice: number
          iniciado_at: string | null
          inicio_segundos: number
          job_id: string
          modelo: string | null
          overlap_segundos: number
          path: string
          segmentos: Json | null
          segundos: number | null
          status: string
          tamanho_bytes: number | null
          tentativas: number
          texto: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          concluido_at?: string | null
          created_at?: string
          erro?: string | null
          fim_segundos?: number | null
          id?: string
          indice: number
          iniciado_at?: string | null
          inicio_segundos?: number
          job_id: string
          modelo?: string | null
          overlap_segundos?: number
          path: string
          segmentos?: Json | null
          segundos?: number | null
          status?: string
          tamanho_bytes?: number | null
          tentativas?: number
          texto?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          concluido_at?: string | null
          created_at?: string
          erro?: string | null
          fim_segundos?: number | null
          id?: string
          indice?: number
          iniciado_at?: string | null
          inicio_segundos?: number
          job_id?: string
          modelo?: string | null
          overlap_segundos?: number
          path?: string
          segmentos?: Json | null
          segundos?: number | null
          status?: string
          tamanho_bytes?: number | null
          tentativas?: number
          texto?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "transcricao_partes_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "transcricao_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      transcricoes_historico: {
        Row: {
          arquivo_nome: string
          arquivo_original_path: string | null
          arquivo_tamanho: number | null
          created_at: string
          duracao_segundos: number | null
          id: string
          instrucoes: string | null
          job_id: string | null
          modelo: string | null
          palavras: number | null
          segmentos: Json | null
          status: string
          tempo_processamento_segundos: number | null
          timestamps_modo: string | null
          transcricao: string
          transcricao_literal: string | null
          transcricao_revisada: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          arquivo_nome: string
          arquivo_original_path?: string | null
          arquivo_tamanho?: number | null
          created_at?: string
          duracao_segundos?: number | null
          id?: string
          instrucoes?: string | null
          job_id?: string | null
          modelo?: string | null
          palavras?: number | null
          segmentos?: Json | null
          status?: string
          tempo_processamento_segundos?: number | null
          timestamps_modo?: string | null
          transcricao?: string
          transcricao_literal?: string | null
          transcricao_revisada?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          arquivo_nome?: string
          arquivo_original_path?: string | null
          arquivo_tamanho?: number | null
          created_at?: string
          duracao_segundos?: number | null
          id?: string
          instrucoes?: string | null
          job_id?: string | null
          modelo?: string | null
          palavras?: number | null
          segmentos?: Json | null
          status?: string
          tempo_processamento_segundos?: number | null
          timestamps_modo?: string | null
          transcricao?: string
          transcricao_literal?: string | null
          transcricao_revisada?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      tribunal_processos: {
        Row: {
          comarca: string | null
          created_at: string
          created_by: string
          data_ultimo_andamento: string | null
          id: string
          numero_processo: string
          status: string
          tribunal: string
          ultimo_andamento: string | null
          updated_at: string
          vara: string | null
        }
        ComputedFields: never
        Insert: {
          comarca?: string | null
          created_at?: string
          created_by: string
          data_ultimo_andamento?: string | null
          id?: string
          numero_processo: string
          status?: string
          tribunal?: string
          ultimo_andamento?: string | null
          updated_at?: string
          vara?: string | null
        }
        Update: {
          comarca?: string | null
          created_at?: string
          created_by?: string
          data_ultimo_andamento?: string | null
          id?: string
          numero_processo?: string
          status?: string
          tribunal?: string
          ultimo_andamento?: string | null
          updated_at?: string
          vara?: string | null
        }
        Relationships: []
      }
      user_activity_events: {
        Row: {
          action: string | null
          created_at: string
          event_type: string
          id: string
          metadata: Json | null
          module: string | null
          path: string | null
          session_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action?: string | null
          created_at?: string
          event_type: string
          id?: string
          metadata?: Json | null
          module?: string | null
          path?: string | null
          session_id?: string | null
          user_id: string
        }
        Update: {
          action?: string | null
          created_at?: string
          event_type?: string
          id?: string
          metadata?: Json | null
          module?: string | null
          path?: string | null
          session_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_activity_events_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "user_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      user_sessions: {
        Row: {
          active_seconds: number
          created_at: string
          device: string | null
          ended_at: string | null
          id: string
          idle_seconds: number
          ip: string | null
          last_seen_at: string
          started_at: string
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active_seconds?: number
          created_at?: string
          device?: string | null
          ended_at?: string | null
          id?: string
          idle_seconds?: number
          ip?: string | null
          last_seen_at?: string
          started_at?: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          active_seconds?: number
          created_at?: string
          device?: string | null
          ended_at?: string | null
          id?: string
          idle_seconds?: number
          ip?: string | null
          last_seen_at?: string
          started_at?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      viabilidade_clientes: {
        Row: {
          advbox_customer_id: string | null
          analise_realizada_em: string | null
          como_conheceu: string | null
          cpf: string
          created_at: string
          created_by: string
          data_nascimento: string | null
          descricao_caso: string | null
          documentos: string[] | null
          email: string | null
          endereco: string | null
          estado_civil: string | null
          id: string
          modelo_usado: string | null
          nome: string
          observacoes: string | null
          parecer_viabilidade: string | null
          profissao: string | null
          recomendacao: string | null
          rg: string | null
          status: string
          telefone: string | null
          tipo_acao: string | null
          tipo_pessoa: string | null
          titulo: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          advbox_customer_id?: string | null
          analise_realizada_em?: string | null
          como_conheceu?: string | null
          cpf: string
          created_at?: string
          created_by: string
          data_nascimento?: string | null
          descricao_caso?: string | null
          documentos?: string[] | null
          email?: string | null
          endereco?: string | null
          estado_civil?: string | null
          id?: string
          modelo_usado?: string | null
          nome: string
          observacoes?: string | null
          parecer_viabilidade?: string | null
          profissao?: string | null
          recomendacao?: string | null
          rg?: string | null
          status?: string
          telefone?: string | null
          tipo_acao?: string | null
          tipo_pessoa?: string | null
          titulo?: string | null
          updated_at?: string
        }
        Update: {
          advbox_customer_id?: string | null
          analise_realizada_em?: string | null
          como_conheceu?: string | null
          cpf?: string
          created_at?: string
          created_by?: string
          data_nascimento?: string | null
          descricao_caso?: string | null
          documentos?: string[] | null
          email?: string | null
          endereco?: string | null
          estado_civil?: string | null
          id?: string
          modelo_usado?: string | null
          nome?: string
          observacoes?: string | null
          parecer_viabilidade?: string | null
          profissao?: string | null
          recomendacao?: string | null
          rg?: string | null
          status?: string
          telefone?: string | null
          tipo_acao?: string | null
          tipo_pessoa?: string | null
          titulo?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      voice_reply_settings: {
        Row: {
          enabled: boolean
          id: number
          portal_enabled: boolean
          updated_at: string
          updated_by: string | null
          voice_id: string | null
          voice_name: string
          whatsapp_mode: string
        }
        ComputedFields: never
        Insert: {
          enabled?: boolean
          id?: number
          portal_enabled?: boolean
          updated_at?: string
          updated_by?: string | null
          voice_id?: string | null
          voice_name?: string
          whatsapp_mode?: string
        }
        Update: {
          enabled?: boolean
          id?: number
          portal_enabled?: boolean
          updated_at?: string
          updated_by?: string | null
          voice_id?: string | null
          voice_name?: string
          whatsapp_mode?: string
        }
        Relationships: []
      }
      wa_respostas_etapas: {
        Row: {
          criado_em: string
          criado_por: string | null
          id: string
          nome: string
          ordem: number
          setor: string
        }
        ComputedFields: never
        Insert: {
          criado_em?: string
          criado_por?: string | null
          id?: string
          nome: string
          ordem?: number
          setor: string
        }
        Update: {
          criado_em?: string
          criado_por?: string | null
          id?: string
          nome?: string
          ordem?: number
          setor?: string
        }
        Relationships: []
      }
      wa_respostas_rapidas: {
        Row: {
          arquivo_mime: string | null
          arquivo_nome: string | null
          arquivo_path: string | null
          ativo: boolean
          atualizado_em: string
          codigo: string
          conteudo: string
          criado_em: string
          criado_por: string | null
          etapa_id: string | null
          id: string
          ordem: number
          setor: string
          tipo: string
          titulo: string | null
          usos: number
        }
        ComputedFields: never
        Insert: {
          arquivo_mime?: string | null
          arquivo_nome?: string | null
          arquivo_path?: string | null
          ativo?: boolean
          atualizado_em?: string
          codigo: string
          conteudo?: string
          criado_em?: string
          criado_por?: string | null
          etapa_id?: string | null
          id?: string
          ordem?: number
          setor: string
          tipo?: string
          titulo?: string | null
          usos?: number
        }
        Update: {
          arquivo_mime?: string | null
          arquivo_nome?: string | null
          arquivo_path?: string | null
          ativo?: boolean
          atualizado_em?: string
          codigo?: string
          conteudo?: string
          criado_em?: string
          criado_por?: string | null
          etapa_id?: string | null
          id?: string
          ordem?: number
          setor?: string
          tipo?: string
          titulo?: string | null
          usos?: number
        }
        Relationships: [
          {
            foreignKeyName: "wa_respostas_rapidas_etapa_id_fkey"
            columns: ["etapa_id"]
            isOneToOne: false
            referencedRelation: "wa_respostas_etapas"
            referencedColumns: ["id"]
          },
        ]
      }
      weekly_prazos_report_config: {
        Row: {
          created_at: string
          day_of_week: number
          enabled: boolean
          group_id: string
          group_name: string | null
          id: string
          send_time: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          day_of_week?: number
          enabled?: boolean
          group_id: string
          group_name?: string | null
          id?: string
          send_time?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          day_of_week?: number
          enabled?: boolean
          group_id?: string
          group_name?: string | null
          id?: string
          send_time?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      weekly_prazos_report_logs: {
        Row: {
          config_id: string | null
          error_message: string | null
          group_id: string | null
          group_name: string | null
          id: string
          message_preview: string | null
          prazos_atrasados: number | null
          prazos_pendentes: number | null
          sent_at: string
          status: string
        }
        ComputedFields: never
        Insert: {
          config_id?: string | null
          error_message?: string | null
          group_id?: string | null
          group_name?: string | null
          id?: string
          message_preview?: string | null
          prazos_atrasados?: number | null
          prazos_pendentes?: number | null
          sent_at?: string
          status?: string
        }
        Update: {
          config_id?: string | null
          error_message?: string | null
          group_id?: string | null
          group_name?: string | null
          id?: string
          message_preview?: string | null
          prazos_atrasados?: number | null
          prazos_pendentes?: number | null
          sent_at?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "weekly_prazos_report_logs_config_id_fkey"
            columns: ["config_id"]
            isOneToOne: false
            referencedRelation: "weekly_prazos_report_config"
            referencedColumns: ["id"]
          },
        ]
      }
      weekly_report_logs: {
        Row: {
          config_id: string | null
          error_message: string | null
          group_id: string | null
          group_name: string | null
          id: string
          message_preview: string | null
          sent_at: string
          status: string
          tasks_overdue: number | null
          tasks_upcoming: number | null
        }
        ComputedFields: never
        Insert: {
          config_id?: string | null
          error_message?: string | null
          group_id?: string | null
          group_name?: string | null
          id?: string
          message_preview?: string | null
          sent_at?: string
          status?: string
          tasks_overdue?: number | null
          tasks_upcoming?: number | null
        }
        Update: {
          config_id?: string | null
          error_message?: string | null
          group_id?: string | null
          group_name?: string | null
          id?: string
          message_preview?: string | null
          sent_at?: string
          status?: string
          tasks_overdue?: number | null
          tasks_upcoming?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "weekly_report_logs_config_id_fkey"
            columns: ["config_id"]
            isOneToOne: false
            referencedRelation: "weekly_task_report_config"
            referencedColumns: ["id"]
          },
        ]
      }
      weekly_task_report_config: {
        Row: {
          auto_enabled: boolean
          created_at: string
          day_of_week: number
          enabled: boolean
          frequency: string
          group_id: string
          group_name: string | null
          id: string
          last_sent_date: string | null
          send_time: string
          timezone: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auto_enabled?: boolean
          created_at?: string
          day_of_week?: number
          enabled?: boolean
          frequency?: string
          group_id: string
          group_name?: string | null
          id?: string
          last_sent_date?: string | null
          send_time?: string
          timezone?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          auto_enabled?: boolean
          created_at?: string
          day_of_week?: number
          enabled?: boolean
          frequency?: string
          group_id?: string
          group_name?: string | null
          id?: string
          last_sent_date?: string | null
          send_time?: string
          timezone?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      whatsapp_agents: {
        Row: {
          connection_changed_at: string | null
          connection_status: string | null
          created_at: string | null
          description: string | null
          id: string
          is_active: boolean | null
          is_default: boolean | null
          last_webhook_at: string | null
          name: string
          phone_number: string | null
          sector: string
          updated_at: string | null
          user_id: string
          webhook_configured: boolean | null
          zapi_client_token: string | null
          zapi_instance_id: string | null
          zapi_token: string | null
        }
        ComputedFields: never
        Insert: {
          connection_changed_at?: string | null
          connection_status?: string | null
          created_at?: string | null
          description?: string | null
          id?: string
          is_active?: boolean | null
          is_default?: boolean | null
          last_webhook_at?: string | null
          name?: string
          phone_number?: string | null
          sector?: string
          updated_at?: string | null
          user_id: string
          webhook_configured?: boolean | null
          zapi_client_token?: string | null
          zapi_instance_id?: string | null
          zapi_token?: string | null
        }
        Update: {
          connection_changed_at?: string | null
          connection_status?: string | null
          created_at?: string | null
          description?: string | null
          id?: string
          is_active?: boolean | null
          is_default?: boolean | null
          last_webhook_at?: string | null
          name?: string
          phone_number?: string | null
          sector?: string
          updated_at?: string | null
          user_id?: string
          webhook_configured?: boolean | null
          zapi_client_token?: string | null
          zapi_instance_id?: string | null
          zapi_token?: string | null
        }
        Relationships: []
      }
      whatsapp_ai_agent_training_docs: {
        Row: {
          agent_pack_id: string
          created_at: string
          created_by: string | null
          file_name: string
          file_path: string
          file_size: number | null
          id: string
          is_primary: boolean
          mime_type: string | null
        }
        ComputedFields: never
        Insert: {
          agent_pack_id: string
          created_at?: string
          created_by?: string | null
          file_name: string
          file_path: string
          file_size?: number | null
          id?: string
          is_primary?: boolean
          mime_type?: string | null
        }
        Update: {
          agent_pack_id?: string
          created_at?: string
          created_by?: string | null
          file_name?: string
          file_path?: string
          file_size?: number | null
          id?: string
          is_primary?: boolean
          mime_type?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_ai_agent_training_docs_agent_pack_id_fkey"
            columns: ["agent_pack_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_ai_agents_pack"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_ai_agents_pack: {
        Row: {
          agent_color: string | null
          communication_style: string | null
          created_at: string
          description: string | null
          direcionamento: string
          handoff_to_agent_ids: string[]
          icon_name: string | null
          id: string
          instance_agent_id: string
          is_active: boolean
          is_public: boolean
          modelo: string
          name: string
          org_position: number
          org_role: string | null
          org_stage_id: string | null
          purpose: string | null
          response_delay_seconds: number | null
          restrict_to_training: boolean | null
          sector: string
          sign_agent_name: boolean | null
          split_long_messages: boolean | null
          system_prompt: string
          temperatura: number
          updated_at: string
          use_emojis: boolean | null
          versao_prompt: number
        }
        ComputedFields: never
        Insert: {
          agent_color?: string | null
          communication_style?: string | null
          created_at?: string
          description?: string | null
          direcionamento?: string
          handoff_to_agent_ids?: string[]
          icon_name?: string | null
          id?: string
          instance_agent_id: string
          is_active?: boolean
          is_public?: boolean
          modelo?: string
          name: string
          org_position?: number
          org_role?: string | null
          org_stage_id?: string | null
          purpose?: string | null
          response_delay_seconds?: number | null
          restrict_to_training?: boolean | null
          sector: string
          sign_agent_name?: boolean | null
          split_long_messages?: boolean | null
          system_prompt: string
          temperatura?: number
          updated_at?: string
          use_emojis?: boolean | null
          versao_prompt?: number
        }
        Update: {
          agent_color?: string | null
          communication_style?: string | null
          created_at?: string
          description?: string | null
          direcionamento?: string
          handoff_to_agent_ids?: string[]
          icon_name?: string | null
          id?: string
          instance_agent_id?: string
          is_active?: boolean
          is_public?: boolean
          modelo?: string
          name?: string
          org_position?: number
          org_role?: string | null
          org_stage_id?: string | null
          purpose?: string | null
          response_delay_seconds?: number | null
          restrict_to_training?: boolean | null
          sector?: string
          sign_agent_name?: boolean | null
          split_long_messages?: boolean | null
          system_prompt?: string
          temperatura?: number
          updated_at?: string
          use_emojis?: boolean | null
          versao_prompt?: number
        }
        Relationships: [
          {
            foreignKeyName: "fk_agents_pack_org_stage"
            columns: ["org_stage_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_ai_org_stages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_ai_agents_pack_instance_agent_id_fkey"
            columns: ["instance_agent_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_agents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_ai_agents_pack_instance_agent_id_fkey"
            columns: ["instance_agent_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_agents_public"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_ai_agents_pack_versions: {
        Row: {
          agent_id: string
          change_note: string | null
          changed_by: string | null
          created_at: string
          id: string
          modelo: string
          system_prompt: string
          temperatura: number
          versao: number
        }
        ComputedFields: never
        Insert: {
          agent_id: string
          change_note?: string | null
          changed_by?: string | null
          created_at?: string
          id?: string
          modelo: string
          system_prompt: string
          temperatura: number
          versao: number
        }
        Update: {
          agent_id?: string
          change_note?: string | null
          changed_by?: string | null
          created_at?: string
          id?: string
          modelo?: string
          system_prompt?: string
          temperatura?: number
          versao?: number
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_ai_agents_pack_versions_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_ai_agents_pack"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_ai_audit_log: {
        Row: {
          ai_response_attempted: string | null
          contact_phone: string | null
          conversation_id: string | null
          created_at: string
          event_type: string
          handoff_message: string | null
          handoff_reason: string | null
          id: string
          metadata: Json | null
        }
        ComputedFields: never
        Insert: {
          ai_response_attempted?: string | null
          contact_phone?: string | null
          conversation_id?: string | null
          created_at?: string
          event_type?: string
          handoff_message?: string | null
          handoff_reason?: string | null
          id?: string
          metadata?: Json | null
        }
        Update: {
          ai_response_attempted?: string | null
          contact_phone?: string | null
          conversation_id?: string | null
          created_at?: string
          event_type?: string
          handoff_message?: string | null
          handoff_reason?: string | null
          id?: string
          metadata?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_ai_audit_log_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "commercial_wa_conversations"
            referencedColumns: ["lead_id"]
          },
          {
            foreignKeyName: "whatsapp_ai_audit_log_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "commercial_wa_messages"
            referencedColumns: ["lead_id"]
          },
          {
            foreignKeyName: "whatsapp_ai_audit_log_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_ai_config: {
        Row: {
          agent_id: string | null
          agent_name: string
          auto_load_chat_history: boolean
          behavior_prompt: string | null
          communication_style: string
          company_description: string | null
          company_name: string | null
          created_at: string
          elevenlabs_voice_id: string | null
          id: string
          inactivity_message: string | null
          inactivity_timeout_minutes: number | null
          include_advbox_context: boolean
          include_internal_notes: boolean
          is_active: boolean
          purpose: string
          response_delay_seconds: number
          restrict_topics: boolean
          show_typing_indicator: boolean
          sign_agent_name: boolean
          split_long_messages: boolean
          updated_at: string
          use_emojis: boolean
          user_id: string
          voice_response_enabled: boolean
          website_url: string | null
        }
        ComputedFields: never
        Insert: {
          agent_id?: string | null
          agent_name?: string
          auto_load_chat_history?: boolean
          behavior_prompt?: string | null
          communication_style?: string
          company_description?: string | null
          company_name?: string | null
          created_at?: string
          elevenlabs_voice_id?: string | null
          id?: string
          inactivity_message?: string | null
          inactivity_timeout_minutes?: number | null
          include_advbox_context?: boolean
          include_internal_notes?: boolean
          is_active?: boolean
          purpose?: string
          response_delay_seconds?: number
          restrict_topics?: boolean
          show_typing_indicator?: boolean
          sign_agent_name?: boolean
          split_long_messages?: boolean
          updated_at?: string
          use_emojis?: boolean
          user_id: string
          voice_response_enabled?: boolean
          website_url?: string | null
        }
        Update: {
          agent_id?: string | null
          agent_name?: string
          auto_load_chat_history?: boolean
          behavior_prompt?: string | null
          communication_style?: string
          company_description?: string | null
          company_name?: string | null
          created_at?: string
          elevenlabs_voice_id?: string | null
          id?: string
          inactivity_message?: string | null
          inactivity_timeout_minutes?: number | null
          include_advbox_context?: boolean
          include_internal_notes?: boolean
          is_active?: boolean
          purpose?: string
          response_delay_seconds?: number
          restrict_topics?: boolean
          show_typing_indicator?: boolean
          sign_agent_name?: boolean
          split_long_messages?: boolean
          updated_at?: string
          use_emojis?: boolean
          user_id?: string
          voice_response_enabled?: boolean
          website_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_ai_config_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_agents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_ai_config_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_agents_public"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_ai_intents: {
        Row: {
          action_type: string
          action_value: string
          agent_id: string | null
          created_at: string
          id: string
          intent_name: string
          is_active: boolean
          trigger_phrases: string[]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action_type?: string
          action_value?: string
          agent_id?: string | null
          created_at?: string
          id?: string
          intent_name: string
          is_active?: boolean
          trigger_phrases?: string[]
          user_id: string
        }
        Update: {
          action_type?: string
          action_value?: string
          agent_id?: string | null
          created_at?: string
          id?: string
          intent_name?: string
          is_active?: boolean
          trigger_phrases?: string[]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_ai_intents_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_agents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_ai_intents_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_agents_public"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_ai_org_stages: {
        Row: {
          color_hint: string | null
          created_at: string
          description: string | null
          id: string
          is_builtin: boolean
          name: string
          order_index: number
          sector: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          color_hint?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_builtin?: boolean
          name: string
          order_index?: number
          sector: string
          updated_at?: string
        }
        Update: {
          color_hint?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_builtin?: boolean
          name?: string
          order_index?: number
          sector?: string
          updated_at?: string
        }
        Relationships: []
      }
      whatsapp_ai_sector_defaults: {
        Row: {
          communication_style: string | null
          created_at: string
          inactivity_message: string | null
          inactivity_timeout_minutes: number | null
          max_split_parts: number | null
          min_send_interval_seconds: number | null
          purpose: string | null
          response_delay_seconds: number | null
          restrict_to_training: boolean | null
          sector: string
          send_jitter_seconds: number | null
          sign_agent_name: boolean | null
          split_long_messages: boolean | null
          split_max_pause_seconds: number | null
          split_min_pause_seconds: number | null
          split_threshold_chars: number | null
          updated_at: string
          use_emojis: boolean | null
        }
        ComputedFields: never
        Insert: {
          communication_style?: string | null
          created_at?: string
          inactivity_message?: string | null
          inactivity_timeout_minutes?: number | null
          max_split_parts?: number | null
          min_send_interval_seconds?: number | null
          purpose?: string | null
          response_delay_seconds?: number | null
          restrict_to_training?: boolean | null
          sector: string
          send_jitter_seconds?: number | null
          sign_agent_name?: boolean | null
          split_long_messages?: boolean | null
          split_max_pause_seconds?: number | null
          split_min_pause_seconds?: number | null
          split_threshold_chars?: number | null
          updated_at?: string
          use_emojis?: boolean | null
        }
        Update: {
          communication_style?: string | null
          created_at?: string
          inactivity_message?: string | null
          inactivity_timeout_minutes?: number | null
          max_split_parts?: number | null
          min_send_interval_seconds?: number | null
          purpose?: string | null
          response_delay_seconds?: number | null
          restrict_to_training?: boolean | null
          sector?: string
          send_jitter_seconds?: number | null
          sign_agent_name?: boolean | null
          split_long_messages?: boolean | null
          split_max_pause_seconds?: number | null
          split_min_pause_seconds?: number | null
          split_threshold_chars?: number | null
          updated_at?: string
          use_emojis?: boolean | null
        }
        Relationships: []
      }
      whatsapp_ai_training_docs: {
        Row: {
          agent_id: string | null
          category: string
          content: string
          content_type: string
          created_at: string
          file_name: string | null
          file_url: string | null
          id: string
          priority: string
          status: string
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          agent_id?: string | null
          category?: string
          content: string
          content_type?: string
          created_at?: string
          file_name?: string | null
          file_url?: string | null
          id?: string
          priority?: string
          status?: string
          title: string
          user_id: string
        }
        Update: {
          agent_id?: string | null
          category?: string
          content?: string
          content_type?: string
          created_at?: string
          file_name?: string | null
          file_url?: string | null
          id?: string
          priority?: string
          status?: string
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_ai_training_docs_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_agents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_ai_training_docs_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_agents_public"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_ai_usage_logs: {
        Row: {
          agent_id: string | null
          completion_tokens: number | null
          conversation_id: string | null
          cost_brl: number | null
          created_at: string
          id: string
          metadata: Json | null
          model: string | null
          prompt_tokens: number | null
          total_tokens: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          agent_id?: string | null
          completion_tokens?: number | null
          conversation_id?: string | null
          cost_brl?: number | null
          created_at?: string
          id?: string
          metadata?: Json | null
          model?: string | null
          prompt_tokens?: number | null
          total_tokens?: number | null
          user_id: string
        }
        Update: {
          agent_id?: string | null
          completion_tokens?: number | null
          conversation_id?: string | null
          cost_brl?: number | null
          created_at?: string
          id?: string
          metadata?: Json | null
          model?: string | null
          prompt_tokens?: number | null
          total_tokens?: number | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_ai_usage_logs_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_agents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_ai_usage_logs_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_agents_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_ai_usage_logs_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "commercial_wa_conversations"
            referencedColumns: ["lead_id"]
          },
          {
            foreignKeyName: "whatsapp_ai_usage_logs_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "commercial_wa_messages"
            referencedColumns: ["lead_id"]
          },
          {
            foreignKeyName: "whatsapp_ai_usage_logs_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_chat_internal_notes: {
        Row: {
          content: string
          conversation_id: string
          created_at: string
          id: string
          user_id: string
          user_name: string
        }
        ComputedFields: never
        Insert: {
          content: string
          conversation_id: string
          created_at?: string
          id?: string
          user_id: string
          user_name?: string
        }
        Update: {
          content?: string
          conversation_id?: string
          created_at?: string
          id?: string
          user_id?: string
          user_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_chat_internal_notes_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "commercial_wa_conversations"
            referencedColumns: ["lead_id"]
          },
          {
            foreignKeyName: "whatsapp_chat_internal_notes_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "commercial_wa_messages"
            referencedColumns: ["lead_id"]
          },
          {
            foreignKeyName: "whatsapp_chat_internal_notes_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_contacts: {
        Row: {
          bot_disabled: boolean
          chat_summary: string | null
          created_at: string
          email: string | null
          id: string
          lid: string | null
          name: string | null
          notes: string | null
          phone: string
          profile_picture_url: string | null
          tags: string[]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          bot_disabled?: boolean
          chat_summary?: string | null
          created_at?: string
          email?: string | null
          id?: string
          lid?: string | null
          name?: string | null
          notes?: string | null
          phone: string
          profile_picture_url?: string | null
          tags?: string[]
          updated_at?: string
          user_id: string
        }
        Update: {
          bot_disabled?: boolean
          chat_summary?: string | null
          created_at?: string
          email?: string | null
          id?: string
          lid?: string | null
          name?: string | null
          notes?: string | null
          phone?: string
          profile_picture_url?: string | null
          tags?: string[]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      whatsapp_conversation_assignees: {
        Row: {
          assigned_at: string
          conversation_id: string
          id: string
          user_id: string
          user_name: string
        }
        ComputedFields: never
        Insert: {
          assigned_at?: string
          conversation_id: string
          id?: string
          user_id: string
          user_name: string
        }
        Update: {
          assigned_at?: string
          conversation_id?: string
          id?: string
          user_id?: string
          user_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_conversation_assignees_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "commercial_wa_conversations"
            referencedColumns: ["lead_id"]
          },
          {
            foreignKeyName: "whatsapp_conversation_assignees_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "commercial_wa_messages"
            referencedColumns: ["lead_id"]
          },
          {
            foreignKeyName: "whatsapp_conversation_assignees_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_conversation_summaries: {
        Row: {
          conversation_id: string
          created_at: string
          generated_at: string
          generated_by: string | null
          id: string
          message_count_at_generation: number
          model_used: string | null
          summary: string
          token_count_input: number | null
          token_count_output: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          conversation_id: string
          created_at?: string
          generated_at?: string
          generated_by?: string | null
          id?: string
          message_count_at_generation?: number
          model_used?: string | null
          summary: string
          token_count_input?: number | null
          token_count_output?: number | null
          updated_at?: string
        }
        Update: {
          conversation_id?: string
          created_at?: string
          generated_at?: string
          generated_by?: string | null
          id?: string
          message_count_at_generation?: number
          model_used?: string | null
          summary?: string
          token_count_input?: number | null
          token_count_output?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_conversation_summaries_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: true
            referencedRelation: "commercial_wa_conversations"
            referencedColumns: ["lead_id"]
          },
          {
            foreignKeyName: "whatsapp_conversation_summaries_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: true
            referencedRelation: "commercial_wa_messages"
            referencedColumns: ["lead_id"]
          },
          {
            foreignKeyName: "whatsapp_conversation_summaries_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: true
            referencedRelation: "whatsapp_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_conversations: {
        Row: {
          agent_id: string | null
          ai_disabled: boolean
          canonical_chat_id: string | null
          channel: string
          channel_page_id: string | null
          channel_user_id: string | null
          contact_lid: string | null
          contact_name: string | null
          contact_phone: string
          conversation_state: NonNullable<Json>
          created_at: string
          group_id: string | null
          group_metadata_updated_at: string | null
          group_participants: NonNullable<Json>
          hidden_due_to_merge: boolean
          id: string
          is_archived: boolean
          is_favorite: boolean
          is_group: boolean
          is_muted_until: string | null
          is_new_contact: boolean
          is_pinned: boolean
          last_message: string | null
          last_message_at: string | null
          lead_id: string | null
          lead_status: string | null
          merge_reason: string | null
          merged_at: string | null
          merged_into_id: string | null
          profile_picture_url: string | null
          sector: string
          unread_count: number
          updated_at: string
          user_id: string
          zapi_instance_id: string | null
        }
        ComputedFields: never
        Insert: {
          agent_id?: string | null
          ai_disabled?: boolean
          canonical_chat_id?: string | null
          channel?: string
          channel_page_id?: string | null
          channel_user_id?: string | null
          contact_lid?: string | null
          contact_name?: string | null
          contact_phone: string
          conversation_state?: NonNullable<Json>
          created_at?: string
          group_id?: string | null
          group_metadata_updated_at?: string | null
          group_participants?: NonNullable<Json>
          hidden_due_to_merge?: boolean
          id?: string
          is_archived?: boolean
          is_favorite?: boolean
          is_group?: boolean
          is_muted_until?: string | null
          is_new_contact?: boolean
          is_pinned?: boolean
          last_message?: string | null
          last_message_at?: string | null
          lead_id?: string | null
          lead_status?: string | null
          merge_reason?: string | null
          merged_at?: string | null
          merged_into_id?: string | null
          profile_picture_url?: string | null
          sector?: string
          unread_count?: number
          updated_at?: string
          user_id: string
          zapi_instance_id?: string | null
        }
        Update: {
          agent_id?: string | null
          ai_disabled?: boolean
          canonical_chat_id?: string | null
          channel?: string
          channel_page_id?: string | null
          channel_user_id?: string | null
          contact_lid?: string | null
          contact_name?: string | null
          contact_phone?: string
          conversation_state?: NonNullable<Json>
          created_at?: string
          group_id?: string | null
          group_metadata_updated_at?: string | null
          group_participants?: NonNullable<Json>
          hidden_due_to_merge?: boolean
          id?: string
          is_archived?: boolean
          is_favorite?: boolean
          is_group?: boolean
          is_muted_until?: string | null
          is_new_contact?: boolean
          is_pinned?: boolean
          last_message?: string | null
          last_message_at?: string | null
          lead_id?: string | null
          lead_status?: string | null
          merge_reason?: string | null
          merged_at?: string | null
          merged_into_id?: string | null
          profile_picture_url?: string | null
          sector?: string
          unread_count?: number
          updated_at?: string
          user_id?: string
          zapi_instance_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_conversations_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_ai_agents_pack"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_conversations_merged_into_id_fkey"
            columns: ["merged_into_id"]
            isOneToOne: false
            referencedRelation: "commercial_wa_conversations"
            referencedColumns: ["lead_id"]
          },
          {
            foreignKeyName: "whatsapp_conversations_merged_into_id_fkey"
            columns: ["merged_into_id"]
            isOneToOne: false
            referencedRelation: "commercial_wa_messages"
            referencedColumns: ["lead_id"]
          },
          {
            foreignKeyName: "whatsapp_conversations_merged_into_id_fkey"
            columns: ["merged_into_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_human_config: {
        Row: {
          active: boolean
          created_at: string
          id: string
          label: string | null
          phone_number: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          id?: string
          label?: string | null
          phone_number: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          id?: string
          label?: string | null
          phone_number?: string
          updated_at?: string
        }
        Relationships: []
      }
      whatsapp_lid_map: {
        Row: {
          created_at: string
          id: string
          lid: string
          name: string | null
          phone: string | null
          sector: string
          source: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          lid: string
          name?: string | null
          phone?: string | null
          sector: string
          source?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          lid?: string
          name?: string | null
          phone?: string | null
          sector?: string
          source?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      whatsapp_message_send_log: {
        Row: {
          attempted_at: string
          error_text: string | null
          id: string
          instance_agent_id: string | null
          latency_ms: number | null
          message_id: string | null
          payload: Json | null
          phone_to: string | null
          queue_id: string | null
          status_http: number | null
          zapi_response: Json | null
        }
        ComputedFields: never
        Insert: {
          attempted_at?: string
          error_text?: string | null
          id?: string
          instance_agent_id?: string | null
          latency_ms?: number | null
          message_id?: string | null
          payload?: Json | null
          phone_to?: string | null
          queue_id?: string | null
          status_http?: number | null
          zapi_response?: Json | null
        }
        Update: {
          attempted_at?: string
          error_text?: string | null
          id?: string
          instance_agent_id?: string | null
          latency_ms?: number | null
          message_id?: string | null
          payload?: Json | null
          phone_to?: string | null
          queue_id?: string | null
          status_http?: number | null
          zapi_response?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_message_send_log_instance_agent_id_fkey"
            columns: ["instance_agent_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_agents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_message_send_log_instance_agent_id_fkey"
            columns: ["instance_agent_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_agents_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_message_send_log_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "commercial_wa_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_message_send_log_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_message_send_log_queue_id_fkey"
            columns: ["queue_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_send_queue"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_messages: {
        Row: {
          channel: string | null
          channel_message_id: string | null
          content: string
          conversation_id: string
          created_at: string
          delivered_at: string | null
          edited_at: string | null
          group_sender_name: string | null
          group_sender_phone: string | null
          id: string
          is_ai_response: boolean
          is_from_contact: boolean
          is_starred: boolean
          media_mime: string | null
          media_processed_at: string | null
          media_url: string | null
          message_type: string
          original_content: string | null
          persisted_at: string
          provider_timestamp: string | null
          read_at: string | null
          replied_to_id: string | null
          sector: string | null
          sender_cargo: string | null
          sender_name: string | null
          sender_user_id: string | null
          sent_at: string | null
          sent_content: string | null
          status: string
          transcription: string | null
          user_id: string
          webhook_received_at: string | null
          zapi_instance_id: string | null
          zapi_message_id: string | null
        }
        ComputedFields: never
        Insert: {
          channel?: string | null
          channel_message_id?: string | null
          content?: string
          conversation_id: string
          created_at?: string
          delivered_at?: string | null
          edited_at?: string | null
          group_sender_name?: string | null
          group_sender_phone?: string | null
          id?: string
          is_ai_response?: boolean
          is_from_contact?: boolean
          is_starred?: boolean
          media_mime?: string | null
          media_processed_at?: string | null
          media_url?: string | null
          message_type?: string
          original_content?: string | null
          persisted_at?: string
          provider_timestamp?: string | null
          read_at?: string | null
          replied_to_id?: string | null
          sector?: string | null
          sender_cargo?: string | null
          sender_name?: string | null
          sender_user_id?: string | null
          sent_at?: string | null
          sent_content?: string | null
          status?: string
          transcription?: string | null
          user_id: string
          webhook_received_at?: string | null
          zapi_instance_id?: string | null
          zapi_message_id?: string | null
        }
        Update: {
          channel?: string | null
          channel_message_id?: string | null
          content?: string
          conversation_id?: string
          created_at?: string
          delivered_at?: string | null
          edited_at?: string | null
          group_sender_name?: string | null
          group_sender_phone?: string | null
          id?: string
          is_ai_response?: boolean
          is_from_contact?: boolean
          is_starred?: boolean
          media_mime?: string | null
          media_processed_at?: string | null
          media_url?: string | null
          message_type?: string
          original_content?: string | null
          persisted_at?: string
          provider_timestamp?: string | null
          read_at?: string | null
          replied_to_id?: string | null
          sector?: string | null
          sender_cargo?: string | null
          sender_name?: string | null
          sender_user_id?: string | null
          sent_at?: string | null
          sent_content?: string | null
          status?: string
          transcription?: string | null
          user_id?: string
          webhook_received_at?: string | null
          zapi_instance_id?: string | null
          zapi_message_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "commercial_wa_conversations"
            referencedColumns: ["lead_id"]
          },
          {
            foreignKeyName: "whatsapp_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "commercial_wa_messages"
            referencedColumns: ["lead_id"]
          },
          {
            foreignKeyName: "whatsapp_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_messages_replied_to_id_fkey"
            columns: ["replied_to_id"]
            isOneToOne: false
            referencedRelation: "commercial_wa_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_messages_replied_to_id_fkey"
            columns: ["replied_to_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_send_queue: {
        Row: {
          attempts: number
          caption: string | null
          category: string
          created_at: string
          created_by: string | null
          dedupe_key: string | null
          file_name: string | null
          id: string
          last_error: string | null
          media_url: string | null
          message: string | null
          message_type: string
          metadata: Json | null
          origin_id: string | null
          origin_table: string | null
          phone: string
          priority: number
          scheduled_at: string
          sector: string
          sent_at: string | null
          status: string
          updated_at: string
          vary_text: boolean
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          caption?: string | null
          category: string
          created_at?: string
          created_by?: string | null
          dedupe_key?: string | null
          file_name?: string | null
          id?: string
          last_error?: string | null
          media_url?: string | null
          message?: string | null
          message_type?: string
          metadata?: Json | null
          origin_id?: string | null
          origin_table?: string | null
          phone: string
          priority?: number
          scheduled_at?: string
          sector?: string
          sent_at?: string | null
          status?: string
          updated_at?: string
          vary_text?: boolean
        }
        Update: {
          attempts?: number
          caption?: string | null
          category?: string
          created_at?: string
          created_by?: string | null
          dedupe_key?: string | null
          file_name?: string | null
          id?: string
          last_error?: string | null
          media_url?: string | null
          message?: string | null
          message_type?: string
          metadata?: Json | null
          origin_id?: string | null
          origin_table?: string | null
          phone?: string
          priority?: number
          scheduled_at?: string
          sector?: string
          sent_at?: string | null
          status?: string
          updated_at?: string
          vary_text?: boolean
        }
        Relationships: []
      }
      whatsapp_send_settings: {
        Row: {
          daily_cap: number
          enabled: boolean
          id: string
          jitter_seconds: number
          last_sent_at: string | null
          min_interval_seconds: number
          quiet_hours_end: string
          quiet_hours_start: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          daily_cap?: number
          enabled?: boolean
          id?: string
          jitter_seconds?: number
          last_sent_at?: string | null
          min_interval_seconds?: number
          quiet_hours_end?: string
          quiet_hours_start?: string
          updated_at?: string
        }
        Update: {
          daily_cap?: number
          enabled?: boolean
          id?: string
          jitter_seconds?: number
          last_sent_at?: string | null
          min_interval_seconds?: number
          quiet_hours_end?: string
          quiet_hours_start?: string
          updated_at?: string
        }
        Relationships: []
      }
      whatsapp_signature_settings: {
        Row: {
          ai_template: string
          created_at: string
          enabled: boolean
          id: string
          include_cargo: boolean
          sector: string
          template: string
          updated_at: string
          use_full_name: boolean
        }
        ComputedFields: never
        Insert: {
          ai_template?: string
          created_at?: string
          enabled?: boolean
          id?: string
          include_cargo?: boolean
          sector: string
          template?: string
          updated_at?: string
          use_full_name?: boolean
        }
        Update: {
          ai_template?: string
          created_at?: string
          enabled?: boolean
          id?: string
          include_cargo?: boolean
          sector?: string
          template?: string
          updated_at?: string
          use_full_name?: boolean
        }
        Relationships: []
      }
      whatsapp_tags: {
        Row: {
          color: string
          created_at: string
          id: string
          name: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          color?: string
          created_at?: string
          id?: string
          name: string
          user_id: string
        }
        Update: {
          color?: string
          created_at?: string
          id?: string
          name?: string
          user_id?: string
        }
        Relationships: []
      }
      whatsapp_webhook_logs: {
        Row: {
          event_type: string
          id: string
          payload: Json | null
          processed_at: string | null
          processing_ms: number | null
          processing_status: string | null
          received_at: string
          sector: string | null
          user_id: string
          zapi_instance_id: string | null
          zapi_message_id: string | null
        }
        ComputedFields: never
        Insert: {
          event_type: string
          id?: string
          payload?: Json | null
          processed_at?: string | null
          processing_ms?: number | null
          processing_status?: string | null
          received_at?: string
          sector?: string | null
          user_id: string
          zapi_instance_id?: string | null
          zapi_message_id?: string | null
        }
        Update: {
          event_type?: string
          id?: string
          payload?: Json | null
          processed_at?: string | null
          processing_ms?: number | null
          processing_status?: string | null
          received_at?: string
          sector?: string | null
          user_id?: string
          zapi_instance_id?: string | null
          zapi_message_id?: string | null
        }
        Relationships: []
      }
      wiki_artigos: {
        Row: {
          autor_id: string
          categoria_id: string | null
          conteudo: string
          created_at: string
          id: string
          status: string
          tags: string[] | null
          titulo: string
          updated_at: string
          visualizacoes: number
        }
        ComputedFields: never
        Insert: {
          autor_id: string
          categoria_id?: string | null
          conteudo?: string
          created_at?: string
          id?: string
          status?: string
          tags?: string[] | null
          titulo: string
          updated_at?: string
          visualizacoes?: number
        }
        Update: {
          autor_id?: string
          categoria_id?: string | null
          conteudo?: string
          created_at?: string
          id?: string
          status?: string
          tags?: string[] | null
          titulo?: string
          updated_at?: string
          visualizacoes?: number
        }
        Relationships: [
          {
            foreignKeyName: "wiki_artigos_categoria_id_fkey"
            columns: ["categoria_id"]
            isOneToOne: false
            referencedRelation: "wiki_categorias"
            referencedColumns: ["id"]
          },
        ]
      }
      wiki_categorias: {
        Row: {
          created_at: string
          descricao: string | null
          id: string
          nome: string
          ordem: number
          parent_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          descricao?: string | null
          id?: string
          nome: string
          ordem?: number
          parent_id?: string | null
        }
        Update: {
          created_at?: string
          descricao?: string | null
          id?: string
          nome?: string
          ordem?: number
          parent_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "wiki_categorias_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "wiki_categorias"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      commercial_wa_conversations: {
        Row: {
          conversation_state: Json | null
          created_at: string | null
          crm_lead_id: string | null
          last_message: string | null
          last_update: string | null
          lead_id: string | null
          lead_name: string | null
          phone: string | null
          photo_url: string | null
          qualification_status: string | null
          unread_count: number | null
          updated_at: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          conversation_state?: Json | null
          created_at?: string | null
          crm_lead_id?: string | null
          last_message?: string | null
          last_update?: string | null
          lead_id?: string | null
          lead_name?: string | null
          phone?: string | null
          photo_url?: string | null
          qualification_status?: string | null
          unread_count?: number | null
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          conversation_state?: Json | null
          created_at?: string | null
          crm_lead_id?: string | null
          last_message?: string | null
          last_update?: string | null
          lead_id?: string | null
          lead_name?: string | null
          phone?: string | null
          photo_url?: string | null
          qualification_status?: string | null
          unread_count?: number | null
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      commercial_wa_messages: {
        Row: {
          conversation_id: string | null
          direction: string | null
          id: string | null
          lead_id: string | null
          message: string | null
          message_id: string | null
          phone: string | null
          read_at: string | null
          status: string | null
          timestamp: string | null
          user_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "whatsapp_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "commercial_wa_conversations"
            referencedColumns: ["lead_id"]
          },
          {
            foreignKeyName: "whatsapp_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "commercial_wa_messages"
            referencedColumns: ["lead_id"]
          },
          {
            foreignKeyName: "whatsapp_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      fin_kpis_subtipo: {
        Row: {
          mes: string | null
          pendente: number | null
          qtd: number | null
          realizado: number | null
          subtipo: string | null
          tipo: string | null
          total: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      fin_view_unificada: {
        Row: {
          advbox_category_id: number | null
          advbox_cost_center_id: number | null
          advbox_customer_id: number | null
          advbox_transaction_id: string | null
          anexo_urls: string[] | null
          asaas_charge_id: string | null
          categoria: string | null
          centro_custo_id: string | null
          cliente_advbox_id: number | null
          cliente_nome: string | null
          competencia: string | null
          conta_origem_id: string | null
          created_at: string | null
          created_by: string | null
          data: string | null
          data_pagamento: string | null
          data_vencimento: string | null
          descricao: string | null
          fonte: string | null
          forma_pagamento: string | null
          funcionario_nome: string | null
          id: string | null
          juros_percent: number | null
          lawsuit_advbox_id: number | null
          multa_percent: number | null
          observacoes: string | null
          origem: string | null
          parent_lancamento_id: string | null
          pendente_sync_advbox: boolean | null
          processo_id: string | null
          reembolsado_em: string | null
          reembolsavel: boolean | null
          repetir_meses: number | null
          sigilo: boolean | null
          status: string | null
          subtipo_despesa: string | null
          subtipo_receita: string | null
          sync_attempted_at: string | null
          sync_error: string | null
          tipo: string | null
          updated_at: string | null
          valor: number | null
          valor_juros: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      tarefas_v: {
        Row: {
          advbox_task_id: string | null
          alterado_em: string | null
          bloco: string | null
          categoria: string | null
          concluida_em: string | null
          conclusao_origem: string | null
          customers_display: string | null
          id: string | null
          lawsuit_id: number | null
          prazo: string | null
          primeira_vez_vista_em: string | null
          process_number: string | null
          responsaveis: Json | null
          responsible: string | null
          responsible_user_ids: number[] | null
          status: string | null
          synced_at: string | null
          task: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      v_fin_cobrancas_problematicas: {
        Row: {
          asaas_id: string | null
          billing_type: string | null
          customer_cpf_cnpj: string | null
          customer_name: string | null
          description: string | null
          due_date: string | null
          generation_state: string | null
          lancamento_id: string | null
          payment_date: string | null
          status_gateway: string | null
          status_sistema: string | null
          tipo: string | null
          valor_sistema: number | null
          value: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      v_fin_duplicacoes_logicas: {
        Row: {
          advbox_ids: string[] | null
          cliente_nome: string | null
          data_vencimento: string | null
          descricao_key: string | null
          first_created: string | null
          ids: string[] | null
          last_created: string | null
          qtd: number | null
          tipo: string | null
          valor: number | null
          valor_total: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      v_fin_duplicatas_reais: {
        Row: {
          advbox_ids: string[] | null
          data_vencimento: string | null
          descricao: string | null
          duplicatas: number | null
          ids: string[] | null
          origens: string[] | null
          tipo: string | null
          valor: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      v_flow_api_calls_hora: {
        Row: {
          chamadas: number | null
          duracao_media_ms: number | null
          falhas: number | null
          hora: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      v_flow_engine_health: {
        Row: {
          chamadas_janela: number | null
          chamadas_ultima_hora: number | null
          duracao_ms: number | null
          escopo: string | null
          excecoes_abertas: number | null
          itens_processados: number | null
          janela_inicio: string | null
          last_run_at: string | null
          last_run_message: string | null
          last_run_status: string | null
          lock_expires_at: string | null
          lock_holder: string | null
          modo: string | null
          processos_sem_fluxo: number | null
          runs_ativas: number | null
          runs_em_excecao: number | null
          tarefas_na_fila: number | null
        }
        ComputedFields: never
        Insert: {
          chamadas_janela?: number | null
          chamadas_ultima_hora?: never
          duracao_ms?: number | null
          escopo?: string | null
          excecoes_abertas?: never
          itens_processados?: number | null
          janela_inicio?: string | null
          last_run_at?: string | null
          last_run_message?: string | null
          last_run_status?: string | null
          lock_expires_at?: string | null
          lock_holder?: string | null
          modo?: never
          processos_sem_fluxo?: never
          runs_ativas?: never
          runs_em_excecao?: never
          tarefas_na_fila?: never
        }
        Update: {
          chamadas_janela?: number | null
          chamadas_ultima_hora?: never
          duracao_ms?: number | null
          escopo?: string | null
          excecoes_abertas?: never
          itens_processados?: number | null
          janela_inicio?: string | null
          last_run_at?: string | null
          last_run_message?: string | null
          last_run_status?: string | null
          lock_expires_at?: string | null
          lock_holder?: string | null
          modo?: never
          processos_sem_fluxo?: never
          runs_ativas?: never
          runs_em_excecao?: never
          tarefas_na_fila?: never
        }
        Relationships: []
      }
      v_portal_clientes_admin: {
        Row: {
          advbox_client_id: string | null
          bloqueado: boolean | null
          bloqueado_motivo: string | null
          consentimento_at: string | null
          consentimento_lgpd: boolean | null
          cpf: string | null
          created_at: string | null
          email: string | null
          id: string | null
          ip_ultimo_acesso: string | null
          last_login_at: string | null
          nome: string | null
          observacoes: string | null
          status: string | null
          total_processos: number | null
          ultimo_acesso: string | null
          ultimo_login_at: string | null
          updated_at: string | null
          user_id: string | null
          whatsapp: string | null
          whatsapp_verificado: boolean | null
        }
        ComputedFields: never
        Insert: {
          advbox_client_id?: string | null
          bloqueado?: boolean | null
          bloqueado_motivo?: string | null
          consentimento_at?: string | null
          consentimento_lgpd?: boolean | null
          cpf?: string | null
          created_at?: string | null
          email?: string | null
          id?: string | null
          ip_ultimo_acesso?: string | null
          last_login_at?: string | null
          nome?: string | null
          observacoes?: string | null
          status?: string | null
          total_processos?: never
          ultimo_acesso?: string | null
          ultimo_login_at?: never
          updated_at?: string | null
          user_id?: string | null
          whatsapp?: string | null
          whatsapp_verificado?: boolean | null
        }
        Update: {
          advbox_client_id?: string | null
          bloqueado?: boolean | null
          bloqueado_motivo?: string | null
          consentimento_at?: string | null
          consentimento_lgpd?: boolean | null
          cpf?: string | null
          created_at?: string | null
          email?: string | null
          id?: string | null
          ip_ultimo_acesso?: string | null
          last_login_at?: string | null
          nome?: string | null
          observacoes?: string | null
          status?: string | null
          total_processos?: never
          ultimo_acesso?: string | null
          ultimo_login_at?: never
          updated_at?: string | null
          user_id?: string | null
          whatsapp?: string | null
          whatsapp_verificado?: boolean | null
        }
        Relationships: []
      }
      v_portal_diagnostico: {
        Row: {
          advbox_client_id: number | null
          advbox_client_name: string | null
          cpf: string | null
          cpf_digits: string | null
          motivo_provavel: string | null
          nome: string | null
          portal_cliente_id: string | null
          processos_advbox: number | null
          processos_advbox_com_cnj: number | null
          processos_vinculados: number | null
          status: string | null
          status_sincronizacao: string | null
          ultima_sincronizacao_advbox: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      whatsapp_agents_public: {
        Row: {
          created_at: string | null
          description: string | null
          id: string | null
          is_active: boolean | null
          is_default: boolean | null
          name: string | null
          phone_number: string | null
          sector: string | null
          webhook_configured: boolean | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          description?: string | null
          id?: string | null
          is_active?: boolean | null
          is_default?: boolean | null
          name?: string | null
          phone_number?: string | null
          sector?: string | null
          webhook_configured?: boolean | null
        }
        Update: {
          created_at?: string | null
          description?: string | null
          id?: string | null
          is_active?: boolean | null
          is_default?: boolean | null
          name?: string | null
          phone_number?: string | null
          sector?: string | null
          webhook_configured?: boolean | null
        }
        Relationships: []
      }
    }
    Functions: {
      advbox_registration_report_data: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      claim_queue_items: {
        Args: { _limit?: number }
        Returns: {
          attempts: number
          caption: string | null
          category: string
          created_at: string
          created_by: string | null
          dedupe_key: string | null
          file_name: string | null
          id: string
          last_error: string | null
          media_url: string | null
          message: string | null
          message_type: string
          metadata: Json | null
          origin_id: string | null
          origin_table: string | null
          phone: string
          priority: number
          scheduled_at: string
          sector: string
          sent_at: string | null
          status: string
          updated_at: string
          vary_text: boolean
        }[]
        SetofOptions: {
          from: "*"
          to: "whatsapp_send_queue"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      colaboradores_advbox_basico: {
        Args: Record<PropertyKey, never>
        Returns: {
          advbox_ativo: boolean
          advbox_user_id: number
          ativo: boolean
          cargo: string
          id: string
          intranet_ativo: boolean
          intranet_user_id: string
          nome: string
          setor: string
          vinculo_confirmado: boolean
        }[]
      }
      crm_followups_gerar_lembretes: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      crm_funil_avancar: { Args: Record<PropertyKey, never>; Returns: number }
      crm_potenciais_leads: {
        Args: { p_ate: string; p_de: string; p_min?: number }
        Returns: {
          campanha: string
          conversation_id: string
          dia_entrada: string
          entrou_em: string
          etapa: string
          lead_id: string
          msgs_cliente_dia: number
          msgs_cliente_total: number
          msgs_nossas: number
          nome: string
          origem: string
          responsavel_id: string
          telefone: string
          ultima_msg: string
          ultima_msg_do_cliente: boolean
          ultima_msg_em: string
        }[]
      }
      crm_remarketing_aprovar: { Args: { p_campanha: string }; Returns: number }
      crm_remarketing_publico: {
        Args: { p_campanha?: string; p_publico: Json }
        Returns: {
          conversation_id: string
          etapa: string
          lead_id: string
          nome: string
          telefone: string
        }[]
      }
      crm_telefone_chave: { Args: { p: string }; Returns: string }
      dashboard_principal: { Args: { p_days?: number }; Returns: Json }
      detectar_tipo_recebimento: {
        Args: { _categoria: string; _descricao: string }
        Returns: Database["public"]["Enums"]["tipo_recebimento_enum"]
      }
      doc_norm: { Args: { t: string }; Returns: string }
      doc_rotulo_norm: { Args: { p: string }; Returns: string }
      docai_buscar: {
        Args: {
          p_client_id: number
          p_embedding?: string
          p_limit?: number
          p_query: string
          p_tipos?: string[]
        }
        Returns: {
          chunk_id: string
          chunk_index: number
          content: string
          document_type: string
          drive_file_id: string
          file_name: string
          file_path: string
          file_type: string
          page_number: number
          score_final: number
          score_texto: number
          score_vetor: number
          sheet_name: string
          web_view_link: string
        }[]
      }
      docai_buscar_clientes: {
        Args: { p_limit?: number; p_termo: string }
        Returns: {
          cidade: string
          client_id: number
          cpf: string
          folder_id: string
          folder_name: string
          homonimos: number
          nome: string
          processo: string
        }[]
      }
      docai_definir_pasta_cliente: {
        Args: {
          p_client_id: number
          p_folder_id: string
          p_folder_name: string
          p_matched_by?: string
        }
        Returns: {
          criado: boolean
          folder_id: string
          folder_name: string
        }[]
      }
      docai_inserir_chunks: {
        Args: { p_file_id: string; p_rows: Json }
        Returns: number
      }
      docai_lock: { Args: { p_minutos?: number }; Returns: boolean }
      docai_unlock: { Args: Record<PropertyKey, never>; Returns: undefined }
      fin_acordo_judicial_criar: {
        Args: { p_acordo: Json; p_parcelas: Json }
        Returns: string
      }
      fin_clean_customer_name: { Args: { p: string }; Returns: string }
      fin_conferencia_clientes: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      fin_consolidar_duplicacao: { Args: { p_ids: string[] }; Returns: Json }
      fin_desc_equivalente: {
        Args: { p_parcela: string; p_parent: string }
        Returns: boolean
      }
      fin_desc_sem_parcela: { Args: { p_text: string }; Returns: string }
      fin_inferir_subtipo: {
        Args: { p_categoria: string; p_descricao: string; p_tipo: string }
        Returns: string
      }
      fin_is_parcela: { Args: { p_text: string }; Returns: boolean }
      fin_is_suppressed: {
        Args: { _external_id: string; _source: string }
        Returns: boolean
      }
      fin_neutralizar_totais_parcelamento: {
        Args: Record<PropertyKey, never>
        Returns: {
          fantasmas_marcados: number
          totais_marcados: number
        }[]
      }
      fin_nome_cliente_invalido: { Args: { p: string }; Returns: boolean }
      fin_norm_text: { Args: { p_text: string }; Returns: string }
      fin_normalize_bank_name: { Args: { p_name: string }; Returns: string }
      fin_parcela_total: { Args: { p_text: string }; Returns: number }
      fin_resolver_por_nome_parcial: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      fin_texto_hash_movimentacao: {
        Args: { p_texto: string }
        Returns: string
      }
      flow_advbox_ids: { Args: { _user_id: string }; Returns: number[] }
      flow_dashboard_resumo: { Args: Record<PropertyKey, never>; Returns: Json }
      flow_execucoes_listar: {
        Args: {
          p_area?: string
          p_ate?: string
          p_atrasadas?: boolean
          p_busca?: string
          p_de?: string
          p_direcao?: string
          p_em_excecao?: boolean
          p_flow_id?: string
          p_ordenar?: string
          p_pagina?: number
          p_paradas_dias?: number
          p_responsavel?: number
          p_status?: string
          p_tamanho?: number
        }
        Returns: Json
      }
      flow_execucoes_pausar: {
        Args: { p_ids: string[]; p_justificativa: string; p_pausar: boolean }
        Returns: number
      }
      flow_ia_registrar_uso: {
        Args: {
          p_cache_hits: number
          p_chamadas: number
          p_custo: number
          p_tokens_entrada: number
          p_tokens_saida: number
        }
        Returns: undefined
      }
      flow_pode_operar: { Args: { _user_id: string }; Returns: boolean }
      flow_run_visivel: {
        Args: { _run_id: string; _user_id: string }
        Returns: boolean
      }
      get_agent_effective_config: {
        Args: { p_agent_id: string }
        Returns: Json
      }
      get_all_profiles: {
        Args: Record<PropertyKey, never>
        Returns: {
          address: string | null
          address_number: string | null
          approved: boolean
          avatar_url: string | null
          birth_date: string | null
          cargo: string | null
          celular: string | null
          cep: string | null
          city: string | null
          complement: string | null
          cpf: string | null
          created_at: string
          full_name: string | null
          id: string
          join_date: string | null
          language_preference: string | null
          neighborhood: string | null
          notify_email: boolean
          notify_push: boolean
          notify_whatsapp: boolean
          oab: string | null
          onboarding_completed: boolean
          phone: string | null
          rg: string | null
          state: string | null
          theme_preference: string | null
          updated_at: string
          user_id: string
          user_kind: string
        }[]
        SetofOptions: {
          from: "*"
          to: "profiles"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_drive_connection_status:
        | {
            Args: Record<PropertyKey, never>
            Returns: {
              connected: boolean
              email: string
              folder_id: string
            }[]
          }
        | {
            Args: { _user_id?: string }
            Returns: {
              connected: boolean
              email: string
              folder_id: string
            }[]
          }
      get_financial_role: { Args: { _user_id: string }; Returns: string }
      has_financial_access: { Args: { _user_id: string }; Returns: boolean }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      inss_judicial_pode: { Args: { _u: string }; Returns: boolean }
      internal_latest_messages: {
        Args: { p_conversation_ids: string[] }
        Returns: {
          content: string
          conversation_id: string
          created_at: string
          id: string
          is_edited: boolean
          reply_to_id: string | null
          sender_id: string
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "messages"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      internal_unread_counts: {
        Args: Record<PropertyKey, never>
        Returns: {
          conversation_id: string
          unread_count: number
        }[]
      }
      is_approved: { Args: { _user_id: string }; Returns: boolean }
      is_conversation_participant: {
        Args: { _conversation_id: string; _user_id: string }
        Returns: boolean
      }
      mcp_decide_operation: {
        Args: { p_approve: boolean; p_id: string }
        Returns: Json
      }
      mcp_financial_report: {
        Args: { p_from: string; p_to: string }
        Returns: Json
      }
      mcp_request_operation: {
        Args: { p_operation: string; p_payload: Json; p_request_key: string }
        Returns: string
      }
      merge_duplicate_conversations: {
        Args: { _user_id: string }
        Returns: {
          deleted_rows: number
          merged_groups: number
        }[]
      }
      nfse_agendar_baixa_manual: {
        Args: {
          p_lancamento_id: string
          p_payment_id: string
          p_previa?: boolean
          p_user_id: string
          p_valor?: number
        }
        Returns: Json
      }
      nfse_remover_da_fila: {
        Args: {
          p_lancamento_id: string
          p_motivo: string
          p_payment_id: string
          p_user_id: string
        }
        Returns: number
      }
      notify_whatsapp_note_mentions: {
        Args: {
          p_contact_name: string
          p_contact_phone: string
          p_conversation_id: string
          p_mentioned_user_ids: string[]
          p_note_excerpt: string
        }
        Returns: number
      }
      portal_explicacao_classe: {
        Args: { p_tipo_acao: string }
        Returns: string
      }
      portal_explicacao_fase_classe: {
        Args: { p_status: string; p_tipo_acao: string }
        Returns: string
      }
      portal_explicacao_situacao: {
        Args: { p_status: string }
        Returns: string
      }
      portal_glossario_explicacao: {
        Args: { p_texto: string }
        Returns: string
      }
      precat_buscar_clientes: {
        Args: { p_limit?: number; p_termo: string }
        Returns: {
          advbox_id: number
          cnpj: string
          cpf: string
          document: string
          email: string
          homonimos: number
          name: string
          person_type: string
          phone: string
          processo: string
          processos_count: number
          tribunal: string
        }[]
      }
      precat_consolidar_duplicidades_cnj: {
        Args: { p_run_id?: string }
        Returns: number
      }
      sentencas_alertas_exec: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      sentencas_criar_tarefa: {
        Args: {
          p_confirmado: boolean
          p_prazo: string
          p_responsavel: string
          p_sentenca: string
          p_titulo: string
        }
        Returns: string
      }
      sentencas_integrar_recurso: {
        Args: { p_confirmado: boolean; p_recurso: string }
        Returns: string
      }
      sentencas_notificar: { Args: Record<PropertyKey, never>; Returns: number }
      sentencas_pode: { Args: { p_id: string }; Returns: boolean }
      sentencas_storage_pode: { Args: { p_path: string }; Returns: boolean }
      sentencas_vincular_recebimento: {
        Args: {
          p_confirmado: boolean
          p_lancamento: string
          p_sentenca: string
        }
        Returns: undefined
      }
      sync_asaas_charge_to_fin_lancamento: {
        Args: { p_charge_id: string }
        Returns: undefined
      }
      tarefas_categoria: { Args: { titulo: string }; Returns: string }
      unaccent: { Args: { "": string }; Returns: string }
      verificar_documento_marcado: {
        Args: { p_codigo: string }
        Returns: {
          cpf_mascarado: string
          data_marcacao: string
          encontrado: boolean
          hash_original: string
          iniciais_cliente: string
          intensidade: string
        }[]
      }
      wa_buscar_clientes_advbox: {
        Args: { p_limit?: number; p_termo: string }
        Returns: {
          advbox_id: number
          name: string
          phone: string
        }[]
      }
      wa_repair_dry_run: {
        Args: { p_sector?: string }
        Returns: {
          candidate_type: string
          sector: string
          source_conversation_id: string
          source_messages: number
          target_conversation_id: string
          target_messages: number
          technical_key: string
        }[]
      }
      wa_resposta_rapida_usada: { Args: { p_id: string }; Returns: undefined }
      whatsapp_first_contact_conversation_ids: {
        Args: Record<PropertyKey, never>
        Returns: {
          conversation_id: string
        }[]
      }
      whatsapp_merge_conversations_by_id: {
        Args: { p_reason?: string; p_source: string; p_target: string }
        Returns: Json
      }
    }
    Enums: {
      app_role:
        | "admin"
        | "advogado"
        | "assistente_juridico"
        | "administrativo"
        | "estagiario"
        | "cliente"
      fase_processual:
        | "inicial"
        | "citacao"
        | "instrucao"
        | "julgamento"
        | "recurso"
        | "execucao"
        | "encerrado"
      flow_classification_source: "ia" | "regra" | "manual"
      flow_exception_status: "aberta" | "resolvida" | "ignorada"
      flow_run_status:
        | "ativo"
        | "concluido"
        | "pausado"
        | "em_excecao"
        | "cancelado"
      flow_status: "rascunho" | "ativo" | "pausado" | "arquivado"
      flow_step_type:
        | "gatilho"
        | "criar_tarefa"
        | "aguardar_conclusao"
        | "condicao"
        | "ramificacao"
        | "encerrar"
      flow_trigger_kind:
        | "grupo_acao"
        | "tipo_processo"
        | "area"
        | "fase"
        | "manual"
      prioridade_tarefa: "baixa" | "normal" | "alta" | "urgente"
      resultado_processo:
        | "favoravel"
        | "desfavoravel"
        | "acordo"
        | "parcialmente_favoravel"
      status_processo: "em_andamento" | "suspenso" | "encerrado" | "arquivado"
      status_tarefa: "pendente" | "em_andamento" | "concluida" | "cancelada"
      tipo_processo:
        | "civel"
        | "trabalhista"
        | "previdenciario"
        | "criminal"
        | "administrativo"
        | "tributario"
        | "familia"
        | "consumidor"
        | "outro"
      tipo_recebimento_enum: "PRECATORIO" | "RPV" | "ALVARA"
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
      app_role: [
        "admin",
        "advogado",
        "assistente_juridico",
        "administrativo",
        "estagiario",
        "cliente",
      ],
      fase_processual: [
        "inicial",
        "citacao",
        "instrucao",
        "julgamento",
        "recurso",
        "execucao",
        "encerrado",
      ],
      flow_classification_source: ["ia", "regra", "manual"],
      flow_exception_status: ["aberta", "resolvida", "ignorada"],
      flow_run_status: [
        "ativo",
        "concluido",
        "pausado",
        "em_excecao",
        "cancelado",
      ],
      flow_status: ["rascunho", "ativo", "pausado", "arquivado"],
      flow_step_type: [
        "gatilho",
        "criar_tarefa",
        "aguardar_conclusao",
        "condicao",
        "ramificacao",
        "encerrar",
      ],
      flow_trigger_kind: [
        "grupo_acao",
        "tipo_processo",
        "area",
        "fase",
        "manual",
      ],
      prioridade_tarefa: ["baixa", "normal", "alta", "urgente"],
      resultado_processo: [
        "favoravel",
        "desfavoravel",
        "acordo",
        "parcialmente_favoravel",
      ],
      status_processo: ["em_andamento", "suspenso", "encerrado", "arquivado"],
      status_tarefa: ["pendente", "em_andamento", "concluida", "cancelada"],
      tipo_processo: [
        "civel",
        "trabalhista",
        "previdenciario",
        "criminal",
        "administrativo",
        "tributario",
        "familia",
        "consumidor",
        "outro",
      ],
      tipo_recebimento_enum: ["PRECATORIO", "RPV", "ALVARA"],
    },
  },
} as const
