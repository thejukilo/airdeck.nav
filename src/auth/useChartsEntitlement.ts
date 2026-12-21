import { useEffect, useState } from "react";
import { supabase } from "./supabase";

/**
 * Charts entitlement: true when the signed-in pilot belongs to an Airdeck club
 * whose "charts" module is enabled (billed through the club). Backed by the
 * `nav_has_charts()` SECURITY DEFINER RPC — see supabase/migrations.
 */
export function useChartsEntitlement(userId: string | undefined) {
  const [entitled, setEntitled] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!supabase || !userId) {
      setEntitled(false);
      return;
    }
    let active = true;
    setLoading(true);
    supabase.rpc("nav_has_charts").then(({ data, error }) => {
      if (!active) return;
      setEntitled(!error && data === true);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [userId]);

  return { entitled, loading };
}
