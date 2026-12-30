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
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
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
  public: {
    Tables: {
      admins: {
        Row: {
          criado_em: string
          nome: string | null
          usuario_id: string
        }
        Insert: {
          criado_em?: string
          nome?: string | null
          usuario_id: string
        }
        Update: {
          criado_em?: string
          nome?: string | null
          usuario_id?: string
        }
        Relationships: []
      }
      auditoria: {
        Row: {
          antes: Json | null
          autor_id: string | null
          data: string
          depois: Json | null
          empresa_id: string
          id: string
          registro_id: string | null
          tabela: string
        }
        Insert: {
          antes?: Json | null
          autor_id?: string | null
          data?: string
          depois?: Json | null
          empresa_id: string
          id?: string
          registro_id?: string | null
          tabela: string
        }
        Update: {
          antes?: Json | null
          autor_id?: string | null
          data?: string
          depois?: Json | null
          empresa_id?: string
          id?: string
          registro_id?: string | null
          tabela?: string
        }
        Relationships: [
          {
            foreignKeyName: "auditoria_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      catalogo_itens: {
        Row: {
          atualizado_em: string
          criado_em: string
          custo: number
          descricao: string | null
          dias_para_retorno: number | null
          empresa_id: string
          estoque: number
          estoque_minimo: number
          id: string
          nome: string
          preco: number
          sinonimos: string[]
          tipo: Database["public"]["Enums"]["tipo_item"]
        }
        Insert: {
          atualizado_em?: string
          criado_em?: string
          custo?: number
          descricao?: string | null
          dias_para_retorno?: number | null
          empresa_id: string
          estoque?: number
          estoque_minimo?: number
          id?: string
          nome: string
          preco?: number
          sinonimos?: string[]
          tipo: Database["public"]["Enums"]["tipo_item"]
        }
        Update: {
          atualizado_em?: string
          criado_em?: string
          custo?: number
          descricao?: string | null
          dias_para_retorno?: number | null
          empresa_id?: string
          estoque?: number
          estoque_minimo?: number
          id?: string
          nome?: string
          preco?: number
          sinonimos?: string[]
          tipo?: Database["public"]["Enums"]["tipo_item"]
        }
        Relationships: [
          {
            foreignKeyName: "catalogo_itens_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      catalogo_variantes: {
        Row: {
          ano_ate: number | null
          ano_de: number | null
          atualizado_em: string
          codigo: string | null
          criado_em: string
          custo: number
          empresa_id: string
          estoque: number
          estoque_minimo: number
          id: string
          item_id: string
          marca: string
          modelo: string
          motor_versao: string | null
          preco: number
        }
        Insert: {
          ano_ate?: number | null
          ano_de?: number | null
          atualizado_em?: string
          codigo?: string | null
          criado_em?: string
          custo?: number
          empresa_id: string
          estoque?: number
          estoque_minimo?: number
          id?: string
          item_id: string
          marca: string
          modelo: string
          motor_versao?: string | null
          preco?: number
        }
        Update: {
          ano_ate?: number | null
          ano_de?: number | null
          atualizado_em?: string
          codigo?: string | null
          criado_em?: string
          custo?: number
          empresa_id?: string
          estoque?: number
          estoque_minimo?: number
          id?: string
          item_id?: string
          marca?: string
          modelo?: string
          motor_versao?: string | null
          preco?: number
        }
        Relationships: [
          {
            foreignKeyName: "catalogo_variantes_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "catalogo_variantes_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "catalogo_itens"
            referencedColumns: ["id"]
          },
        ]
      }
      clientes: {
        Row: {
          atualizado_em: string
          cpf: string | null
          criado_em: string
          empresa_id: string
          id: string
          nome: string
          telefone: string | null
        }
        Insert: {
          atualizado_em?: string
          cpf?: string | null
          criado_em?: string
          empresa_id: string
          id?: string
          nome: string
          telefone?: string | null
        }
        Update: {
          atualizado_em?: string
          cpf?: string | null
          criado_em?: string
          empresa_id?: string
          id?: string
          nome?: string
          telefone?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "clientes_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      comunicados: {
        Row: {
          alcance: number
          corpo: string
          criado_em: string
          criado_por: string | null
          enviado_em: string | null
          id: string
          publico: string
          status: string
          titulo: string
        }
        Insert: {
          alcance?: number
          corpo: string
          criado_em?: string
          criado_por?: string | null
          enviado_em?: string | null
          id?: string
          publico?: string
          status?: string
          titulo: string
        }
        Update: {
          alcance?: number
          corpo?: string
          criado_em?: string
          criado_por?: string | null
          enviado_em?: string | null
          id?: string
          publico?: string
          status?: string
          titulo?: string
        }
        Relationships: []
      }
      convites: {
        Row: {
          criado_em: string
          criado_por: string | null
          email: string | null
          empresa_id: string
          expira_em: string
          id: string
          nome: string
          papel: Database["public"]["Enums"]["papel"]
          token: string
          usado: boolean
          usado_em: string | null
          usado_por: string | null
        }
        Insert: {
          criado_em?: string
          criado_por?: string | null
          email?: string | null
          empresa_id: string
          expira_em?: string
          id?: string
          nome: string
          papel?: Database["public"]["Enums"]["papel"]
          token: string
          usado?: boolean
          usado_em?: string | null
          usado_por?: string | null
        }
        Update: {
          criado_em?: string
          criado_por?: string | null
          email?: string | null
          empresa_id?: string
          expira_em?: string
          id?: string
          nome?: string
          papel?: Database["public"]["Enums"]["papel"]
          token?: string
          usado?: boolean
          usado_em?: string | null
          usado_por?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "convites_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      cupons: {
        Row: {
          ativo: boolean
          codigo: string
          criado_em: string
          descricao: string
          duracao: string
          id: string
          max_usos: number | null
          meses: number | null
          percentual: number | null
          stripe_coupon_id: string | null
          stripe_promo_id: string | null
          usos: number
          valor_centavos: number | null
          validade: string | null
        }
        Insert: {
          ativo?: boolean
          codigo: string
          criado_em?: string
          descricao: string
          duracao?: string
          id?: string
          max_usos?: number | null
          meses?: number | null
          percentual?: number | null
          stripe_coupon_id?: string | null
          stripe_promo_id?: string | null
          usos?: number
          valor_centavos?: number | null
          validade?: string | null
        }
        Update: {
          ativo?: boolean
          codigo?: string
          criado_em?: string
          descricao?: string
          duracao?: string
          id?: string
          max_usos?: number | null
          meses?: number | null
          percentual?: number | null
          stripe_coupon_id?: string | null
          stripe_promo_id?: string | null
          usos?: number
          valor_centavos?: number | null
          validade?: string | null
        }
        Relationships: []
      }
      custos_fixos: {
        Row: {
          atualizado_em: string
          criado_em: string
          empresa_id: string
          id: string
          nome: string
          valor: number
        }
        Insert: {
          atualizado_em?: string
          criado_em?: string
          empresa_id: string
          id?: string
          nome: string
          valor: number
        }
        Update: {
          atualizado_em?: string
          criado_em?: string
          empresa_id?: string
          id?: string
          nome?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "custos_fixos_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      despesas: {
        Row: {
          atualizado_em: string
          autor_id: string | null
          categoria: string | null
          criado_em: string
          descricao: string
          empresa_id: string
          id: string
          valor: number
        }
        Insert: {
          atualizado_em?: string
          autor_id?: string | null
          categoria?: string | null
          criado_em?: string
          descricao: string
          empresa_id: string
          id?: string
          valor: number
        }
        Update: {
          atualizado_em?: string
          autor_id?: string | null
          categoria?: string | null
          criado_em?: string
          descricao?: string
          empresa_id?: string
          id?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "despesas_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      empresas: {
        Row: {
          garantia_dias: number | null
          garantia_texto: string | null
          orcamento_validade_dias: number | null
          telefone: string | null
          atualizado_em: string
          cancelada_em: string | null
          cidade: string | null
          criado_em: string
          id: string
          inadimplente_desde: string | null
          isento: boolean
          logo_path: string | null
          nome: string
          onboarding_completo: boolean
          plano: Database["public"]["Enums"]["plano"]
          segmento: Database["public"]["Enums"]["segmento"]
          segmento_livre: string | null
          sku_ativo: boolean
          status_assinatura: Database["public"]["Enums"]["status_assinatura"]
          stripe_customer_id: string | null
          stripe_subscription_id: string | null
        }
        Insert: {
          garantia_dias?: number | null
          garantia_texto?: string | null
          orcamento_validade_dias?: number | null
          telefone?: string | null
          atualizado_em?: string
          cancelada_em?: string | null
          cidade?: string | null
          criado_em?: string
          id?: string
          inadimplente_desde?: string | null
          isento?: boolean
          logo_path?: string | null
          nome: string
          onboarding_completo?: boolean
          plano?: Database["public"]["Enums"]["plano"]
          segmento: Database["public"]["Enums"]["segmento"]
          segmento_livre?: string | null
          sku_ativo?: boolean
          status_assinatura?: Database["public"]["Enums"]["status_assinatura"]
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
        }
        Update: {
          garantia_dias?: number | null
          garantia_texto?: string | null
          orcamento_validade_dias?: number | null
          telefone?: string | null
          atualizado_em?: string
          cancelada_em?: string | null
          cidade?: string | null
          criado_em?: string
          id?: string
          inadimplente_desde?: string | null
          isento?: boolean
          logo_path?: string | null
          nome?: string
          onboarding_completo?: boolean
          plano?: Database["public"]["Enums"]["plano"]
          segmento?: Database["public"]["Enums"]["segmento"]
          segmento_livre?: string | null
          sku_ativo?: boolean
          status_assinatura?: Database["public"]["Enums"]["status_assinatura"]
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
        }
        Relationships: []
      }
      fechamentos: {
        Row: {
          autor_id: string | null
          criado_em: string
          data: string
          diferencas: Json
          empresa_id: string
          id: string
          valores_informados: Json
        }
        Insert: {
          autor_id?: string | null
          criado_em?: string
          data: string
          diferencas?: Json
          empresa_id: string
          id?: string
          valores_informados?: Json
        }
        Update: {
          autor_id?: string | null
          criado_em?: string
          data?: string
          diferencas?: Json
          empresa_id?: string
          id?: string
          valores_informados?: Json
        }
        Relationships: [
          {
            foreignKeyName: "fechamentos_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      fiscal_config: {
        Row: {
          ativo: boolean
          api_key_prefix: string | null
          atualizado_em: string
          cnpj: string | null
          criado_em: string
          empresa_id: string
          endereco_bairro: string | null
          endereco_cep: string | null
          endereco_logradouro: string | null
          endereco_municipio: string | null
          endereco_numero: string | null
          endereco_uf: string | null
          id: string
          inscricao_estadual: string | null
          inscricao_municipal: string | null
          modo: Database["public"]["Enums"]["fiscal_modo"]
          provedor: Database["public"]["Enums"]["fiscal_provedor"]
          regime_tributario: string | null
          webhook_url: string | null
        }
        Insert: {
          ativo?: boolean
          api_key_prefix?: string | null
          atualizado_em?: string
          cnpj?: string | null
          criado_em?: string
          empresa_id: string
          endereco_bairro?: string | null
          endereco_cep?: string | null
          endereco_logradouro?: string | null
          endereco_municipio?: string | null
          endereco_numero?: string | null
          endereco_uf?: string | null
          id?: string
          inscricao_estadual?: string | null
          inscricao_municipal?: string | null
          modo?: Database["public"]["Enums"]["fiscal_modo"]
          provedor?: Database["public"]["Enums"]["fiscal_provedor"]
          regime_tributario?: string | null
          webhook_url?: string | null
        }
        Update: {
          ativo?: boolean
          api_key_prefix?: string | null
          atualizado_em?: string
          cnpj?: string | null
          criado_em?: string
          empresa_id?: string
          endereco_bairro?: string | null
          endereco_cep?: string | null
          endereco_logradouro?: string | null
          endereco_municipio?: string | null
          endereco_numero?: string | null
          endereco_uf?: string | null
          id?: string
          inscricao_estadual?: string | null
          inscricao_municipal?: string | null
          modo?: Database["public"]["Enums"]["fiscal_modo"]
          provedor?: Database["public"]["Enums"]["fiscal_provedor"]
          regime_tributario?: string | null
          webhook_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fiscal_config_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: true
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      fiscal_eventos: {
        Row: {
          atualizado_em: string
          chave_acesso: string | null
          criado_em: string
          empresa_id: string
          id: string
          link_pdf: string | null
          link_xml: string | null
          numero_nota: string | null
          os_id: string
          payload: Json | null
          serie: string | null
          status: Database["public"]["Enums"]["fiscal_status_evento"]
          tentativas: number
          tipo: Database["public"]["Enums"]["fiscal_tipo_evento"]
          ultima_resposta: string | null
        }
        Insert: {
          atualizado_em?: string
          chave_acesso?: string | null
          criado_em?: string
          empresa_id: string
          id?: string
          link_pdf?: string | null
          link_xml?: string | null
          numero_nota?: string | null
          os_id: string
          payload?: Json | null
          serie?: string | null
          status?: Database["public"]["Enums"]["fiscal_status_evento"]
          tentativas?: number
          tipo?: Database["public"]["Enums"]["fiscal_tipo_evento"]
          ultima_resposta?: string | null
        }
        Update: {
          atualizado_em?: string
          chave_acesso?: string | null
          criado_em?: string
          empresa_id?: string
          id?: string
          link_pdf?: string | null
          link_xml?: string | null
          numero_nota?: string | null
          os_id?: string
          payload?: Json | null
          serie?: string | null
          status?: Database["public"]["Enums"]["fiscal_status_evento"]
          tentativas?: number
          tipo?: Database["public"]["Enums"]["fiscal_tipo_evento"]
          ultima_resposta?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fiscal_eventos_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fiscal_eventos_os_id_fkey"
            columns: ["os_id"]
            isOneToOne: false
            referencedRelation: "ordens_servico"
            referencedColumns: ["id"]
          },
        ]
      }
      fiscal_segredos: {
        Row: {
          api_key_hash: string | null
          atualizado_em: string
          bling_access_cifrado: string | null
          bling_expira_em: string | null
          bling_refresh_cifrado: string | null
          criado_em: string
          empresa_id: string
          webhook_secret_cifrado: string | null
        }
        Insert: {
          api_key_hash?: string | null
          atualizado_em?: string
          bling_access_cifrado?: string | null
          bling_expira_em?: string | null
          bling_refresh_cifrado?: string | null
          criado_em?: string
          empresa_id: string
          webhook_secret_cifrado?: string | null
        }
        Update: {
          api_key_hash?: string | null
          atualizado_em?: string
          bling_access_cifrado?: string | null
          bling_expira_em?: string | null
          bling_refresh_cifrado?: string | null
          criado_em?: string
          empresa_id?: string
          webhook_secret_cifrado?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fiscal_segredos_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: true
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      frases_nao_entendidas: {
        Row: {
          criado_em: string
          empresa_id: string
          id: string
          motivo: string
          transcricao: string
        }
        Insert: {
          criado_em?: string
          empresa_id: string
          id?: string
          motivo: string
          transcricao: string
        }
        Update: {
          criado_em?: string
          empresa_id?: string
          id?: string
          motivo?: string
          transcricao?: string
        }
        Relationships: [
          {
            foreignKeyName: "frases_nao_entendidas_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      lembretes: {
        Row: {
          criado_em: string
          data_hora: string
          empresa_id: string
          enviado: boolean
          id: string
          texto: string
          tipo: string
          veiculo_id: string | null
        }
        Insert: {
          criado_em?: string
          data_hora: string
          empresa_id: string
          enviado?: boolean
          id?: string
          texto: string
          tipo?: string
          veiculo_id?: string | null
        }
        Update: {
          criado_em?: string
          data_hora?: string
          empresa_id?: string
          enviado?: boolean
          id?: string
          texto?: string
          tipo?: string
          veiculo_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lembretes_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lembretes_veiculo_id_fkey"
            columns: ["veiculo_id"]
            isOneToOne: false
            referencedRelation: "veiculos"
            referencedColumns: ["id"]
          },
        ]
      }
      membros: {
        Row: {
          ativo: boolean
          atualizado_em: string
          criado_em: string
          email: string | null
          empresa_id: string
          id: string
          nome: string | null
          papel: Database["public"]["Enums"]["papel"]
          usuario_id: string
        }
        Insert: {
          ativo?: boolean
          atualizado_em?: string
          criado_em?: string
          email?: string | null
          empresa_id: string
          id?: string
          nome?: string | null
          papel: Database["public"]["Enums"]["papel"]
          usuario_id: string
        }
        Update: {
          ativo?: boolean
          atualizado_em?: string
          criado_em?: string
          email?: string | null
          empresa_id?: string
          id?: string
          nome?: string | null
          papel?: Database["public"]["Enums"]["papel"]
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "membros_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      movimentos_estoque: {
        Row: {
          autor_id: string | null
          criado_em: string
          empresa_id: string
          id: string
          item_id: string
          motivo: Database["public"]["Enums"]["motivo_movimento"]
          quantidade: number
        }
        Insert: {
          autor_id?: string | null
          criado_em?: string
          empresa_id: string
          id?: string
          item_id: string
          motivo: Database["public"]["Enums"]["motivo_movimento"]
          quantidade: number
        }
        Update: {
          autor_id?: string | null
          criado_em?: string
          empresa_id?: string
          id?: string
          item_id?: string
          motivo?: Database["public"]["Enums"]["motivo_movimento"]
          quantidade?: number
        }
        Relationships: [
          {
            foreignKeyName: "movimentos_estoque_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "movimentos_estoque_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "catalogo_itens"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "movimentos_estoque_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "vw_catalogo_funcionario"
            referencedColumns: ["id"]
          },
        ]
      }
      ordens_servico: {
        Row: {
          entregue_em: string | null
          numero: number
          relato: string | null
          observacoes: string | null
          atualizado_em: string
          autor_id: string | null
          autor_nome: string | null
          cliente_id: string | null
          criado_em: string
          custo_total: number
          empresa_id: string
          forma_pagamento: Database["public"]["Enums"]["forma_pagamento"] | null
          id: string
          origem: Database["public"]["Enums"]["origem_lancamento"]
          parcelas: number
          status: Database["public"]["Enums"]["status_os"]
          taxa: number
          total: number
          transcricao: string | null
          veiculo_id: string | null
        }
        Insert: {
          entregue_em?: string | null
          numero?: number
          relato?: string | null
          observacoes?: string | null
          atualizado_em?: string
          autor_id?: string | null
          autor_nome?: string | null
          cliente_id?: string | null
          criado_em?: string
          custo_total?: number
          empresa_id: string
          forma_pagamento?:
            | Database["public"]["Enums"]["forma_pagamento"]
            | null
          id?: string
          origem?: Database["public"]["Enums"]["origem_lancamento"]
          parcelas?: number
          status?: Database["public"]["Enums"]["status_os"]
          taxa?: number
          total?: number
          transcricao?: string | null
          veiculo_id?: string | null
        }
        Update: {
          entregue_em?: string | null
          numero?: number
          relato?: string | null
          observacoes?: string | null
          atualizado_em?: string
          autor_id?: string | null
          autor_nome?: string | null
          cliente_id?: string | null
          criado_em?: string
          custo_total?: number
          empresa_id?: string
          forma_pagamento?:
            | Database["public"]["Enums"]["forma_pagamento"]
            | null
          id?: string
          origem?: Database["public"]["Enums"]["origem_lancamento"]
          parcelas?: number
          status?: Database["public"]["Enums"]["status_os"]
          taxa?: number
          total?: number
          transcricao?: string | null
          veiculo_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ordens_servico_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ordens_servico_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ordens_servico_veiculo_id_fkey"
            columns: ["veiculo_id"]
            isOneToOne: false
            referencedRelation: "veiculos"
            referencedColumns: ["id"]
          },
        ]
      }
      os_itens: {
        Row: {
          criado_em: string
          custo: number
          descricao: string
          empresa_id: string
          id: string
          item_id: string | null
          os_id: string
          preco: number
          quantidade: number
          tipo: Database["public"]["Enums"]["tipo_item"] | null
          variante_id: string | null
        }
        Insert: {
          criado_em?: string
          custo?: number
          descricao: string
          empresa_id: string
          id?: string
          item_id?: string | null
          os_id: string
          preco?: number
          quantidade?: number
          tipo?: Database["public"]["Enums"]["tipo_item"] | null
          variante_id?: string | null
        }
        Update: {
          criado_em?: string
          custo?: number
          descricao?: string
          empresa_id?: string
          id?: string
          item_id?: string | null
          os_id?: string
          preco?: number
          quantidade?: number
          tipo?: Database["public"]["Enums"]["tipo_item"] | null
          variante_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "os_itens_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "os_itens_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "catalogo_itens"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "os_itens_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "vw_catalogo_funcionario"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "os_itens_os_id_fkey"
            columns: ["os_id"]
            isOneToOne: false
            referencedRelation: "ordens_servico"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "os_itens_os_id_fkey"
            columns: ["os_id"]
            isOneToOne: false
            referencedRelation: "vw_ordens_funcionario"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "os_itens_variante_id_fkey"
            columns: ["variante_id"]
            isOneToOne: false
            referencedRelation: "catalogo_variantes"
            referencedColumns: ["id"]
          },
        ]
      }
      push_inscricoes: {
        Row: {
          chaves: Json
          criado_em: string
          empresa_id: string
          endpoint: string
          id: string
          usuario_id: string
        }
        Insert: {
          chaves: Json
          criado_em?: string
          empresa_id: string
          endpoint: string
          id?: string
          usuario_id: string
        }
        Update: {
          chaves?: Json
          criado_em?: string
          empresa_id?: string
          endpoint?: string
          id?: string
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_inscricoes_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      taxas_pagamento: {
        Row: {
          atualizado_em: string
          criado_em: string
          empresa_id: string
          forma: Database["public"]["Enums"]["forma_pagamento"]
          id: string
          parcelas: number
          percentual: number
        }
        Insert: {
          atualizado_em?: string
          criado_em?: string
          empresa_id: string
          forma: Database["public"]["Enums"]["forma_pagamento"]
          id?: string
          parcelas?: number
          percentual?: number
        }
        Update: {
          atualizado_em?: string
          criado_em?: string
          empresa_id?: string
          forma?: Database["public"]["Enums"]["forma_pagamento"]
          id?: string
          parcelas?: number
          percentual?: number
        }
        Relationships: [
          {
            foreignKeyName: "taxas_pagamento_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      uso_ia: {
        Row: {
          corrigido: boolean
          criado_em: string
          custo: number
          empresa_id: string
          id: string
          segundos_audio: number
          tokens_entrada: number
          tokens_saida: number
        }
        Insert: {
          corrigido?: boolean
          criado_em?: string
          custo?: number
          empresa_id: string
          id?: string
          segundos_audio?: number
          tokens_entrada?: number
          tokens_saida?: number
        }
        Update: {
          corrigido?: boolean
          criado_em?: string
          custo?: number
          empresa_id?: string
          id?: string
          segundos_audio?: number
          tokens_entrada?: number
          tokens_saida?: number
        }
        Relationships: [
          {
            foreignKeyName: "uso_ia_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      veiculos: {
        Row: {
          ano: number | null
          atualizado_em: string
          cliente_id: string | null
          cor: string | null
          criado_em: string
          empresa_id: string
          id: string
          km: number | null
          marca: string | null
          modelo: string | null
          placa: string
        }
        Insert: {
          ano?: number | null
          atualizado_em?: string
          cliente_id?: string | null
          cor?: string | null
          criado_em?: string
          empresa_id: string
          id?: string
          km?: number | null
          marca?: string | null
          modelo?: string | null
          placa: string
        }
        Update: {
          ano?: number | null
          atualizado_em?: string
          cliente_id?: string | null
          cor?: string | null
          criado_em?: string
          empresa_id?: string
          id?: string
          km?: number | null
          marca?: string | null
          modelo?: string | null
          placa?: string
        }
        Relationships: [
          {
            foreignKeyName: "veiculos_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "veiculos_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      vw_catalogo_funcionario: {
        Row: {
          atualizado_em: string | null
          criado_em: string | null
          dias_para_retorno: number | null
          empresa_id: string | null
          estoque: number | null
          estoque_minimo: number | null
          id: string | null
          nome: string | null
          preco: number | null
          tipo: Database["public"]["Enums"]["tipo_item"] | null
        }
        Insert: {
          atualizado_em?: string | null
          criado_em?: string | null
          dias_para_retorno?: number | null
          empresa_id?: string | null
          estoque?: number | null
          estoque_minimo?: number | null
          id?: string | null
          nome?: string | null
          preco?: number | null
          tipo?: Database["public"]["Enums"]["tipo_item"] | null
        }
        Update: {
          atualizado_em?: string | null
          criado_em?: string | null
          dias_para_retorno?: number | null
          empresa_id?: string | null
          estoque?: number | null
          estoque_minimo?: number | null
          id?: string | null
          nome?: string | null
          preco?: number | null
          tipo?: Database["public"]["Enums"]["tipo_item"] | null
        }
        Relationships: [
          {
            foreignKeyName: "catalogo_itens_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      vw_catalogo_variantes_funcionario: {
        Row: {
          ano_ate: number | null
          ano_de: number | null
          atualizado_em: string | null
          codigo: string | null
          criado_em: string | null
          empresa_id: string | null
          estoque: number | null
          estoque_minimo: number | null
          id: string | null
          item_id: string | null
          marca: string | null
          modelo: string | null
          motor_versao: string | null
          preco: number | null
        }
        Insert: {
          ano_ate?: number | null
          ano_de?: number | null
          atualizado_em?: string | null
          codigo?: string | null
          criado_em?: string | null
          empresa_id?: string | null
          estoque?: number | null
          estoque_minimo?: number | null
          id?: string | null
          item_id?: string | null
          marca?: string | null
          modelo?: string | null
          motor_versao?: string | null
          preco?: number | null
        }
        Update: {
          ano_ate?: number | null
          ano_de?: number | null
          atualizado_em?: string | null
          codigo?: string | null
          criado_em?: string | null
          empresa_id?: string | null
          estoque?: number | null
          estoque_minimo?: number | null
          id?: string | null
          item_id?: string | null
          marca?: string | null
          modelo?: string | null
          motor_versao?: string | null
          preco?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "catalogo_variantes_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "catalogo_variantes_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "catalogo_itens"
            referencedColumns: ["id"]
          },
        ]
      }
      vw_ordens_funcionario: {
        Row: {
          entregue_em: string | null
          numero: number | null
          relato: string | null
          observacoes: string | null
          atualizado_em: string | null
          autor_id: string | null
          autor_nome: string | null
          cliente_id: string | null
          criado_em: string | null
          empresa_id: string | null
          forma_pagamento: Database["public"]["Enums"]["forma_pagamento"] | null
          id: string | null
          origem: Database["public"]["Enums"]["origem_lancamento"] | null
          parcelas: number | null
          status: Database["public"]["Enums"]["status_os"] | null
          veiculo_id: string | null
        }
        Insert: {
          atualizado_em?: string | null
          autor_id?: string | null
          cliente_id?: string | null
          criado_em?: string | null
          empresa_id?: string | null
          forma_pagamento?:
            | Database["public"]["Enums"]["forma_pagamento"]
            | null
          id?: string | null
          origem?: Database["public"]["Enums"]["origem_lancamento"] | null
          parcelas?: number | null
          status?: Database["public"]["Enums"]["status_os"] | null
          veiculo_id?: string | null
        }
        Update: {
          atualizado_em?: string | null
          autor_id?: string | null
          cliente_id?: string | null
          criado_em?: string | null
          empresa_id?: string | null
          forma_pagamento?:
            | Database["public"]["Enums"]["forma_pagamento"]
            | null
          id?: string | null
          origem?: Database["public"]["Enums"]["origem_lancamento"] | null
          parcelas?: number | null
          status?: Database["public"]["Enums"]["status_os"] | null
          veiculo_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ordens_servico_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ordens_servico_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ordens_servico_veiculo_id_fkey"
            columns: ["veiculo_id"]
            isOneToOne: false
            referencedRelation: "veiculos"
            referencedColumns: ["id"]
          },
        ]
      }
      vw_os_itens_funcionario: {
        Row: {
          criado_em: string | null
          descricao: string | null
          empresa_id: string | null
          id: string | null
          item_id: string | null
          os_id: string | null
          preco: number | null
          quantidade: number | null
          tipo: Database["public"]["Enums"]["tipo_item"] | null
          variante_id: string | null
        }
        Insert: {
          criado_em?: string | null
          descricao?: string | null
          empresa_id?: string | null
          id?: string | null
          item_id?: string | null
          os_id?: string | null
          preco?: number | null
          quantidade?: number | null
          tipo?: Database["public"]["Enums"]["tipo_item"] | null
          variante_id?: string | null
        }
        Update: {
          criado_em?: string | null
          descricao?: string | null
          empresa_id?: string | null
          id?: string | null
          item_id?: string | null
          os_id?: string | null
          preco?: number | null
          quantidade?: number | null
          tipo?: Database["public"]["Enums"]["tipo_item"] | null
          variante_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "os_itens_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "os_itens_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "catalogo_itens"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "os_itens_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "vw_catalogo_funcionario"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "os_itens_os_id_fkey"
            columns: ["os_id"]
            isOneToOne: false
            referencedRelation: "ordens_servico"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "os_itens_os_id_fkey"
            columns: ["os_id"]
            isOneToOne: false
            referencedRelation: "vw_ordens_funcionario"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      criar_empresa_onboarding: {
        Args: {
          p_cidade: string
          p_nome: string
          p_segmento: Database["public"]["Enums"]["segmento"]
          p_segmento_livre?: string | null
        }
        Returns: string
      }
      e_gerente: { Args: { emp: string }; Returns: boolean }
      e_gestor: { Args: { emp: string }; Returns: boolean }
      e_membro: { Args: { emp: string }; Returns: boolean }
      e_patrao: { Args: { emp: string }; Returns: boolean }
      empresas_do_usuario: { Args: never; Returns: string[] }
      entrar_como_funcionario_demo: { Args: never; Returns: undefined }
      entrar_como_patrao_demo: { Args: never; Returns: undefined }
      excluir_empresa: { Args: { p_empresa_id: string }; Returns: undefined }
      registrar_os: {
        Args: {
          p_cliente_id: string
          p_custo_total: number
          p_empresa_id: string
          p_forma_pagamento: Database["public"]["Enums"]["forma_pagamento"]
          p_itens: Json
          p_origem: Database["public"]["Enums"]["origem_lancamento"]
          p_parcelas: number
          p_status: Database["public"]["Enums"]["status_os"]
          p_taxa: number
          p_total: number
          p_transcricao: string
          p_veiculo_id: string
        }
        Returns: string
      }
      atualizar_os: {
        Args: {
          p_os_id: string
          p_empresa_id: string
          p_veiculo_id: string
          p_cliente_id: string
          p_status: Database["public"]["Enums"]["status_os"]
          p_total: number
          p_custo_total: number
          p_taxa: number
          p_forma_pagamento: Database["public"]["Enums"]["forma_pagamento"]
          p_parcelas: number
          p_itens: Json
        }
        Returns: undefined
      }
      salvar_anotacoes_os: {
        Args: {
          p_os_id: string
          p_relato: string | null
          p_observacoes: string | null
        }
        Returns: undefined
      }
      mudar_status_os: {
        Args: {
          p_os_id: string
          p_status: Database["public"]["Enums"]["status_os"]
        }
        Returns: undefined
      }
      entregar_os: {
        Args: {
          p_os_id: string
          p_forma: Database["public"]["Enums"]["forma_pagamento"]
          p_parcelas: number
        }
        Returns: number
      }
      salvar_variante_funcionario: {
        Args: {
          p_id: string | null
          p_item_id: string
          p_marca: string
          p_modelo: string
          p_ano_de: number | null
          p_ano_ate: number | null
          p_motor_versao: string | null
          p_codigo: string | null
          p_preco: number
          p_estoque: number
          p_estoque_minimo: number
        }
        Returns: string
      }
      adicionar_item_funcionario: {
        Args: {
          p_nome: string
          p_tipo: Database["public"]["Enums"]["tipo_item"]
          p_preco: number
          p_estoque: number
          p_estoque_minimo: number
          p_descricao: string | null
        }
        Returns: string
      }
      importar_catalogo: {
        Args: { p_itens: Json }
        Returns: Json
      }
      historico_os: {
        Args: never
        Returns: {
          id: string
          registro_id: string
          acao: string
          data: string
          autor_id: string | null
          autor_nome: string | null
          autor_papel: string | null
          placa: string | null
          modelo: string | null
          status_antes: string | null
          status_depois: string | null
          total_antes: number | null
          total_depois: number | null
          custo_antes: number | null
          custo_depois: number | null
          depois_do_servico: boolean
        }[]
      }
      incrementar_uso_cupom: {
        Args: { p_promo: string }
        Returns: undefined
      }
    }
    Enums: {
      fiscal_modo: "push" | "pull" | "ambos"
      fiscal_provedor: "aberto" | "bling"
      fiscal_status_evento:
        | "pendente"
        | "enviado"
        | "confirmado"
        | "erro"
        | "cancelado"
      fiscal_tipo_evento: "emissao" | "cancelamento"
      forma_pagamento: "pix" | "dinheiro" | "debito" | "credito"
      motivo_movimento: "venda" | "compra" | "ajuste"
      origem_lancamento: "voz" | "manual"
      papel: "patrao" | "funcionario" | "gerente"
      plano: "basico" | "pro"
      segmento:
        | "oficina_moto"
        | "mecanica"
        | "funilaria"
        | "estetica"
        | "troca_oleo"
        | "borracharia"
        | "auto_center"
        | "autoeletrica"
        | "mecanica_diesel"
        | "ar_condicionado"
        | "outro"
      status_assinatura:
        | "ativa"
        | "pendente"
        | "inadimplente"
        | "bloqueada"
        | "cancelada"
      status_os:
        | "orcamento"
        | "em_servico"
        | "aguardando_peca"
        | "pronto"
        | "entregue"
        | "cancelado"
      tipo_item: "produto" | "servico"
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      fiscal_modo: ["push", "pull", "ambos"],
      fiscal_provedor: ["aberto", "bling"],
      fiscal_status_evento: [
        "pendente",
        "enviado",
        "confirmado",
        "erro",
        "cancelado",
      ],
      fiscal_tipo_evento: ["emissao", "cancelamento"],
      forma_pagamento: ["pix", "dinheiro", "debito", "credito"],
      motivo_movimento: ["venda", "compra", "ajuste"],
      origem_lancamento: ["voz", "manual"],
      papel: ["patrao", "funcionario", "gerente"],
      plano: ["basico", "pro"],
      segmento: [
        "oficina_moto",
        "mecanica",
        "funilaria",
        "estetica",
        "troca_oleo",
        "borracharia",
        "auto_center",
        "autoeletrica",
        "mecanica_diesel",
        "ar_condicionado",
        "outro",
      ],
      status_assinatura: [
        "ativa",
        "pendente",
        "inadimplente",
        "bloqueada",
        "cancelada",
      ],
      status_os: [
        "orcamento",
        "em_servico",
        "aguardando_peca",
        "pronto",
        "entregue",
        "cancelado",
      ],
      tipo_item: ["produto", "servico"],
    },
  },
} as const
