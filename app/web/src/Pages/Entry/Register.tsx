import { useNavigate } from 'react-router';
import { useState, type FormEvent } from 'react';
import GoogleAuthButton from './GoogleAuthButton';
import { api, TOKEN_KEY } from '../../api';

function Register() {
    const navigate = useNavigate();
    const [username, setUsername] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [confirm, setConfirm] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);


    const handleRegister = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setError(null);

        if (password !== confirm) {
            setError("Les deux mots de passe ne correspondent pas.");
            return;
        }

        setLoading(true);

        try {
            const result = await api.register(email.trim(), username.trim(), password);
            sessionStorage.setItem(TOKEN_KEY, result.token);
            navigate("/home");
        } catch (err) {
            setError(err instanceof Error ? err.message : "Une erreur inattendue est survenue.");
        } finally {
            setLoading(false);
        }
    }


    return (
        <main className="flex min-h-screen items-center justify-center bg-bg px-4 py-10 text-text">
            <div className="static bg-bg">
                <button
                    className="absolute top-0 left-0 text-6xl cursor-pointer"
                    onClick={() => navigate("/")}>
                    {String.fromCharCode(8592)}
                </button>
            </div>

            <div className="flex w-full max-w-md flex-col gap-8 rounded-xl bg-bg-secondary p-6 shadow-2xl sm:p-8">
                <h1 className="text-center text-3xl font-semibold">
                    Register
                </h1>
                <form className="flex w-full flex-col items-center gap-5" onSubmit={handleRegister}>
                    <input
                        id="username"
                        type="username"
                        required
                        value={username}
                        onChange={(event) => setUsername(event.target.value)}
                        placeholder="Name"
                        className="w-full rounded-xl border border-text/30 bg-bg px-4 py-3 text-text placeholder:text-text/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text"
                    />

                    <input
                        id="email"
                        type="email"
                        required
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        placeholder="Email"
                        className="w-full rounded-xl border border-text/30 bg-bg px-4 py-3 text-text placeholder:text-text/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text"
                    />

                    <input
                        id="password"
                        type="password"
                        required
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                        placeholder="Password"
                        className="w-full rounded-xl border border-text/30 bg-bg px-4 py-3 text-text placeholder:text-text/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text"
                    />

                    <input
                        id="passwordConfirm"
                        type="password"
                        required
                        value={confirm}
                        onChange={(event) => setConfirm(event.target.value)}
                        placeholder="Confirm password"
                        className="w-full rounded-xl border border-text/30 bg-bg px-4 py-3 text-text placeholder:text-text/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text"
                    />

                    {error && (
                        <p
                            role="alert"
                            className="w-full rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-center text-red-200"
                        >
                            {error}
                        </p>
                    )}

                    <button
                        disabled={loading}
                        className="flex w-full items-center justify-center rounded-xl bg-bg px-5 py-3 text-lg font-semibold text-text shadow-xs shadow-white transition-colors hover:bg-bg/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text disabled:cursor-not-allowed disabled:opacity-60"
                        type="submit"
                    >
                        {loading ? "Création..." : "Register"}
                    </button>
                    <div className="flex w-full items-center gap-4 text-sm text-text/70">
                        <span className="h-px flex-1 bg-text/30" />
                        <span>ou</span>
                        <span className="h-px flex-1 bg-text/30" />
                    </div>
                </form>
                <GoogleAuthButton />
            </div>

        </main>
    )
};

export default Register;
