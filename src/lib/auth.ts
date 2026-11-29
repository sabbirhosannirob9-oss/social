import { supabase } from './supabase';

export interface SignupData {
  fullName: string;
  username: string;
  birthYear: number;
  gender?: string;
  email: string;
  password: string;
}

export async function signUp(data: SignupData) {
  const { data: result, error } = await supabase.auth.signUp({
    email: data.email.trim().toLowerCase(),
    password: data.password,
    options: {
      data: {
        full_name: data.fullName.trim(),
        username: data.username.trim().toLowerCase(),
        birth_year: data.birthYear,
        gender: data.gender || null
      }
    }
  });

  if (error) throw error;

  return result;
}

export async function signIn(
  email: string,
  password: string
) {
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password
  });

  if (error) throw error;

  return data;
}

export async function resetPassword(email: string) {
  const { data, error } =
    await supabase.auth.resetPasswordForEmail(
      email.trim().toLowerCase()
    );

  if (error) throw error;

  return data;
}

export async function signOut() {
  const { error } = await supabase.auth.signOut();

  if (error) throw error;
}

export async function getCurrentUser() {
  const { data, error } = await supabase.auth.getUser();

  if (error) throw error;

  return data.user;
}

export async function getCurrentSession() {
  const { data, error } = await supabase.auth.getSession();

  if (error) throw error;

  return data.session;
}

export function onAuthStateChange(
  callback: (event: string, session: any) => void
) {
  const { data } = supabase.auth.onAuthStateChange(
    (event, session) => {
      callback(event, session);
    }
  );

  return data.subscription;
}
