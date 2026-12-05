import { useAuth } from "../context/AuthContext";

export default function GuestSignInModal({
  isOpen,
  onClose,
  resourceName,
  isDarkMode = false,
  onSuccess,
}) {
  const { signInWithGoogle, signingIn, error, clearError } = useAuth();

  if (!isOpen) return null;

  const handleClose = () => {
    clearError?.();
    onClose?.();
  };

  const handleGoogleSignUp = async () => {
    try {
      const signedInUser = await signInWithGoogle();
      if (signedInUser) {
        onClose?.();
        onSuccess?.(signedInUser);
      }
    } catch {
      // AuthContext sets error state for display in the modal
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/65 backdrop-blur-xs animate-fade-in"
      onClick={handleClose}
    >
      <div
        className={`relative w-full max-w-md rounded-2xl sm:rounded-3xl p-6 sm:p-8 shadow-2xl border transition-colors ${
          isDarkMode
            ? "bg-slate-900 border-slate-800 text-slate-100"
            : "bg-white border-slate-100 text-slate-800"
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close Button */}
        <button
          type="button"
          onClick={handleClose}
          className="absolute top-4 right-4 w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          aria-label="Close modal"
        >
          ✕
        </button>

        {/* Icon */}
        <div className="w-12 h-12 rounded-2xl bg-sky-50 dark:bg-sky-950/70 border border-sky-200/70 dark:border-sky-800/70 flex items-center justify-center text-[#0284c7] mb-5">
          <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
              d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
            />
          </svg>
        </div>

        {/* Heading & Copy */}
        <span className="inline-block text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 mb-3">
          Guest Mode Preview
        </span>

        <h2 className={`text-lg sm:text-xl font-bold tracking-tight ${isDarkMode ? "text-white" : "text-slate-900"}`}>
          Sign up with Google to continue
        </h2>

        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-2 leading-relaxed">
          {resourceName
            ? `You are browsing as a guest. Sign up with your Google account to open ${resourceName} and unlock all study materials.`
            : "You are browsing as a guest. Sign up with your Google account to access study materials, PDFs, and unit-wise resources."}
        </p>

        {/* Auth Error Message */}
        {error && (
          <div className="mt-4 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 text-xs flex items-start gap-2">
            <svg className="w-4 h-4 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span className="flex-1">{error}</span>
          </div>
        )}

        {/* Actions */}
        <div className="mt-6 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={handleGoogleSignUp}
            disabled={signingIn}
            className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-3 rounded-xl text-sm font-bold text-white bg-[#0284c7] hover:bg-[#0369a1] shadow-md shadow-[#0284c7]/20 transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {signingIn ? (
              <svg className="animate-spin h-4 w-4 text-white" viewBox="0 0 24 24" fill="none">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path
                  className="opacity-75"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                />
              </svg>
            ) : (
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12.545,10.239v3.821h5.445c-0.712,2.315-2.647,3.972-5.445,3.972c-3.332,0-6.033-2.701-6.033-6.032s2.701-6.032,6.033-6.032c1.498,0,2.866,0.549,3.921,1.453l2.814-2.814C17.503,2.988,15.139,2,12.545,2C7.021,2,2.543,6.477,2.543,12s4.478,10,10.002,10c8.396,0,10.249-7.85,9.426-11.748L12.545,10.239z" />
              </svg>
            )}
            <span>{signingIn ? "Signing up..." : "Sign up with Google"}</span>
          </button>

          <button
            type="button"
            onClick={handleClose}
            className={`w-full px-4 py-2.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
              isDarkMode
                ? "border-slate-800 text-slate-300 hover:bg-slate-800"
                : "border-slate-200 text-slate-600 hover:bg-slate-50"
            }`}
          >
            Continue browsing as Guest
          </button>
        </div>
      </div>
    </div>
  );
}
