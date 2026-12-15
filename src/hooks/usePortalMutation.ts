import { createContext, useContext } from "react";
import { useMutation, type MutationFunction, type UseMutationOptions } from "@tanstack/react-query";
import { assertActive } from "@/lib/auth-session";

export const PortalMutationScope = createContext<AbortSignal | undefined>(undefined);

export function usePortalMutation<TData, TError, TVariables, TContext = unknown>(
  options: UseMutationOptions<TData, TError, TVariables, TContext> & { mutationFn: MutationFunction<TData, TVariables> },
) {
  const sessionSignal = useContext(PortalMutationScope);
  return useMutation({
    ...options,
    // Offline writes are reported to the user instead of queued for another session.
    networkMode: "always",
    onMutate: (variables, context) => {
      assertActive(sessionSignal);
      return options.onMutate?.(variables, context);
    },
    mutationFn: async (variables, context) => {
      assertActive(sessionSignal);
      const result = await options.mutationFn(variables, context);
      assertActive(sessionSignal);
      return result;
    },
    onSuccess: (...args) => {
      if (!sessionSignal?.aborted) return options.onSuccess?.(...args);
    },
  });
}
