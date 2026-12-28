import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import {
  User,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  AlertCircle,
  Loader2,
  Shield,
} from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import loginLogo from '../../../assets/images/login-logo.png';

const Login = () => {
  const navigate = useNavigate();
  const { login, isAuthenticated, isLoading } = useAuth();

  const [showPassword, setShowPassword] = useState(false);
  const [userId, setUserId] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  if (!isLoading && isAuthenticated) {
    return <Navigate to="/modules" replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();

    const trimmedCode = userId.trim();
    if (!trimmedCode || !password) {
      setErrorMessage('Employee code and password are required.');
      return;
    }

    setErrorMessage('');
    setIsSubmitting(true);

    try {
      await login(trimmedCode, password, rememberMe);
      navigate('/modules', { replace: true });
    } catch (error) {
      setErrorMessage(
        error?.message ||
        'Login failed. Please check your credentials and try again.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-screen w-full overflow-hidden flex items-center justify-center p-4 sm:p-6 font-sans select-none bg-[#eef4ff]">
      {/* Soft Diagonal Geometric Enterprise Background */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(135deg, #dceafe 0%, #edf4ff 26%, #f8fbff 54%, #eef4ff 80%, #cfe1ff 100%)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 -left-32 w-[520px] h-[520px] -rotate-45 bg-gradient-to-br from-[#bfd8fe]/55 to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-[12%] -left-24 w-[420px] h-[180px] -rotate-45 bg-white/60"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-36 -right-28 w-[560px] h-[560px] -rotate-45 bg-gradient-to-tl from-[#93c5fd]/45 via-[#dbeafe]/45 to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-[10%] -right-24 w-[440px] h-[160px] -rotate-45 bg-white/55"
      />

      {/* Centered Enterprise Login Card */}
      <div className="relative z-10 w-full max-w-[436px] bg-white rounded-2xl border border-[#e2e8f0] shadow-[0_20px_50px_rgba(15,23,42,0.08)] px-7 sm:px-10 py-9 sm:py-10">
        {/* Top Logo + Heading + Subtitle */}
        <div className="flex flex-col items-center text-center mb-7">
          <img
            src={loginLogo}
            alt="Sanko Gosei Ltd."
            className="h-13 w-auto object-contain mb-5"
          />
          <h1 className="text-[15.5px] sm:text-[19px] font-bold text-[#0f172a] tracking-[-0.02em] leading-snug whitespace-nowrap">
            Sanko Gosei Technology India Pvt Ltd
          </h1>
          <p className="text-[13.5px] text-[#64748b] font-normal mt-1.5">
            Sign in to your account
          </p>
        </div>

        {/* Login Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Backend / Validation Error Message */}
          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-[10px] bg-[#feeceb] border border-[#fecaca] text-[#b91c1c] text-[13px] font-medium select-text"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Field 1: Employee ID / Username */}
          <div>
            <label
              htmlFor="login-user-id"
              className="block text-[12.5px] font-medium text-[#334155] mb-1.5"
            >
              Employee ID
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748b]">
                <User className="w-[17px] h-[17px]" strokeWidth={1.8} />
              </span>
              <input
                id="login-user-id"
                name="userId"
                type="text"
                autoComplete="username"
                placeholder="Enter Employee ID"
                value={userId}
                disabled={isSubmitting}
                onChange={(e) => {
                  setUserId(e.target.value);
                  if (errorMessage) setErrorMessage('');
                }}
                className="w-full h-[46px] pl-10 pr-3.5 bg-[#f8fafc] border-[1.5px] border-[#cbd5e1] rounded-[10px] text-[14px] font-medium text-[#0f172a] placeholder-[#94a3b8] focus:outline-none focus:bg-white focus:border-[#0c1bd6] focus:ring-4 focus:ring-[#0c1bd6]/15 disabled:opacity-60 transition-all"
              />
            </div>
          </div>

          {/* Field 2: Password */}
          <div>
            <label
              htmlFor="login-password"
              className="block text-[12.5px] font-medium text-[#334155] mb-1.5"
            >
              Password
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748b]">
                <Lock className="w-[17px] h-[17px]" strokeWidth={1.8} />
              </span>
              <input
                id="login-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="Enter Password"
                value={password}
                disabled={isSubmitting}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (errorMessage) setErrorMessage('');
                }}
                className="w-full h-[46px] pl-10 pr-10 bg-[#f8fafc] border-[1.5px] border-[#e2e8f0] rounded-[10px] text-[14px] font-medium text-[#0f172a] placeholder-[#94a3b8] focus:outline-none focus:bg-white focus:border-[#0c1bd6] focus:ring-4 focus:ring-[#0c1bd6]/15 disabled:opacity-60 transition-all"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                disabled={isSubmitting}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#64748b] hover:text-[#0f172a] transition-colors cursor-pointer disabled:cursor-not-allowed"
                aria-label="Toggle password visibility"
              >
                {showPassword ? (
                  <EyeOff className="w-[17px] h-[17px]" strokeWidth={1.8} />
                ) : (
                  <Eye className="w-[17px] h-[17px]" strokeWidth={1.8} />
                )}
              </button>
            </div>
          </div>

          {/* Submit CTA Button */}
          <div className="pt-2">
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full h-[46px] rounded-[10px] bg-[#0c1bd6] hover:bg-[#0915ad] active:bg-[#07118c] text-white font-semibold text-[14.5px] shadow-[0_6px_16px_rgba(12,27,214,0.24)] hover:shadow-[0_8px_20px_rgba(12,27,214,0.32)] flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-70 disabled:cursor-not-allowed"
            >
              {isSubmitting ? (
                <>
                  <Loader2
                    className="w-[17px] h-[17px] animate-spin"
                    strokeWidth={2.2}
                  />
                  <span>Signing in...</span>
                </>
              ) : (
                <>
                  <span>Login</span>
                  <ArrowRight className="w-[17px] h-[17px]" strokeWidth={2.2} />
                </>
              )}
            </button>
          </div>
        </form>

        {/* Subtle Footer */}
        <div className="mt-6 flex items-center justify-center gap-1.5 text-[11.5px] text-[#94a3b8] font-medium">
          <span>Enterprise Workspace</span>
          <span>·</span>
          <Shield className="w-3.5 h-3.5 text-[#94a3b8]" strokeWidth={1.8} />
          <span>SSL Secured</span>
        </div>
      </div>
    </div>
  );
};

export default Login;
