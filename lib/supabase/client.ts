"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "./config";

let client: SupabaseClient | null = null;

/**
 * Cliente do Supabase para as páginas privadas (carregado só nelas).
 * - Sessão guardada no navegador e renovada automaticamente (refresh token).
 * - PKCE para os links de recuperação de senha iniciados no próprio site.
 * - detectSessionInUrl desligado: os retornos de e-mail (convite, confirmação,
 *   recuperação) são tratados explicitamente por consumeAuthRedirect().
 */
export function getSupabase(): SupabaseClient {
  if (!client) {
    client = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: {
        flowType: "pkce",
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
        storageKey: "guia-saude-auth",
      },
    });
  }
  return client;
}
