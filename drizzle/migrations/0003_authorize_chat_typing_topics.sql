CREATE OR REPLACE FUNCTION public.can_join_chat_typing(_topic text)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE parts text[] := pg_catalog.string_to_array(_topic, ':'); entity uuid; room uuid;
BEGIN
  IF auth.uid() IS NULL OR parts[1] <> 'typing' THEN RETURN false; END IF;
  entity := parts[3]::uuid;
  IF parts[2] = 'group' THEN
    RETURN EXISTS (SELECT 1 FROM public.group_members WHERE group_id = entity AND user_id = auth.uid());
  ELSIF parts[2] = 'realm' THEN
    IF NOT EXISTS (SELECT 1 FROM public.realm_members WHERE realm_id = entity AND user_id = auth.uid()) THEN RETURN false; END IF;
    IF parts[4] = 'main' THEN RETURN true; END IF;
    room := parts[4]::uuid;
    RETURN EXISTS (SELECT 1 FROM public.realm_rooms WHERE id = room AND realm_id = entity);
  END IF;
  RETURN false;
EXCEPTION WHEN invalid_text_representation THEN RETURN false;
END $$;
REVOKE ALL ON FUNCTION public.can_join_chat_typing(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_join_chat_typing(text) TO authenticated, service_role;
CREATE POLICY "chat typing members receive" ON realtime.messages FOR SELECT TO authenticated USING (extension = 'broadcast' AND public.can_join_chat_typing(realtime.topic()));
CREATE POLICY "chat typing members send" ON realtime.messages FOR INSERT TO authenticated WITH CHECK (extension = 'broadcast' AND public.can_join_chat_typing(realtime.topic()));