import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Clock, ShieldCheck } from 'lucide-react';
import { AnswerPanel } from '../components/chat/AnswerPanel';
import { QuestionComposer } from '../components/chat/QuestionComposer';
import { PaymentStatusCard } from '../components/payment/PaymentStatusCard';
import { useApp } from '../hooks/useAppContext';
import { services } from '../services';
import {
  AIAnswerResult,
  PaymentAuthorizationResult,
  PaymentPhase,
  PaymentQuote,
  SynthesizedVoiceResult,
} from '../types';
import {
  formatNetworkLabel,
  formatUsdc,
  generateDemoId,
  QUESTION_PRICE_USDC,
} from '../utils/format';

export const Workspace: React.FC = () => {
  const {
    settings,
    wallet,
    transactions,
    connectWallet,
    deductDemoBalance,
    addTransaction,
  } = useApp();

  const voices = services.voice.listVoices();
  const [question, setQuestion] = useState('');
  const [selectedVoiceId, setSelectedVoiceId] = useState(settings.defaultVoiceId);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [requestingQuote, setRequestingQuote] = useState(false);

  const [phase, setPhase] = useState<PaymentPhase>('idle');
  const [quote, setQuote] = useState<PaymentQuote | null>(null);
  const [authorization, setAuthorization] = useState<PaymentAuthorizationResult | null>(null);
  const [answer, setAnswer] = useState<AIAnswerResult | null>(null);
  const [voiceResult, setVoiceResult] = useState<SynthesizedVoiceResult | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [simulateFailure, setSimulateFailure] = useState(false);

  const abortControllerRef = useRef<AbortController | null>(null);
  const settleTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setSelectedVoiceId(settings.defaultVoiceId);
  }, [settings.defaultVoiceId]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current);
      }
    };
  }, []);

  const isBusy =
    requestingQuote ||
    phase === 'awaiting_signature' ||
    phase === 'settling_x402' ||
    phase === 'generating_answer' ||
    phase === 'synthesizing_voice';

  const handleReviewQuestion = async () => {
    if (isBusy) return;

    const trimmed = question.trim();
    if (!trimmed) {
      setValidationError('Enter a question or use the simulated voice input first.');
      return;
    }
    if (trimmed.length < 8) {
      setValidationError('Please enter a slightly more specific question (at least 8 characters).');
      return;
    }

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setValidationError(null);
    setErrorMessage(null);
    setAnswer(null);
    setVoiceResult(null);
    setAuthorization(null);
    setRequestingQuote(true);

    try {
      const nextQuote = await services.payments.requestQuote({
        question: trimmed,
        network: settings.network,
        signal: controller.signal,
      });

      setQuote(nextQuote);
      setPhase(wallet.connected ? 'review_required' : 'wallet_required');
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setErrorMessage('Could not prepare simulated payment quote. Please try again.');
      setPhase('failed');
    } finally {
      setRequestingQuote(false);
    }
  };

  const handleConnectFromReview = async () => {
    await connectWallet();
    setPhase('review_required');
  };

  const handleAuthorizeAndExecute = async (overrideSimulateFailure?: boolean) => {
    if (!quote) return;

    let activeWallet = wallet;
    if (!activeWallet.connected || !activeWallet.address) {
      activeWallet = await connectWallet();
    }
    if (!activeWallet.address) return;

    if (activeWallet.usdcBalance < QUESTION_PRICE_USDC) {
      setPhase('failed');
      setErrorMessage(
        'Insufficient simulated Devnet USDC balance. Open the wallet menu in the top bar and click "Top up" to reset your demo balance.'
      );
      return;
    }

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    const shouldFail =
      typeof overrideSimulateFailure === 'boolean' ? overrideSimulateFailure : simulateFailure;

    try {
      setErrorMessage(null);
      setPhase('awaiting_signature');

      const authPromise = services.payments.authorizePayment({
        quote,
        walletAddress: activeWallet.address,
        simulateFailure: shouldFail,
        signal: controller.signal,
      });

      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current);
      }
      settleTimerRef.current = window.setTimeout(() => {
        setPhase((current) => (current === 'awaiting_signature' ? 'settling_x402' : current));
      }, 420);

      const authResult = await authPromise;
      setAuthorization(authResult);
      deductDemoBalance(authResult.amountUsdc);

      setPhase('generating_answer');
      const generatedAnswer = await services.ai.generateAnswer({
        question: question.trim(),
        paymentProof: authResult,
        signal: controller.signal,
      });
      setAnswer(generatedAnswer);

      setPhase('synthesizing_voice');
      const speechText = `${generatedAnswer.summary} ${generatedAnswer.bodyParagraphs.join(' ')}`;
      const synthesizedVoice = await services.voice.synthesizeSpeech({
        text: speechText,
        voiceId: selectedVoiceId,
        signal: controller.signal,
      });
      setVoiceResult(synthesizedVoice);

      addTransaction({
        id: generateDemoId('demo_tx'),
        txHashPlaceholder: authResult.transactionId,
        question: generatedAnswer.question,
        answerSummary: generatedAnswer.summary,
        answerBody: generatedAnswer.bodyParagraphs,
        amountUsdc: authResult.amountUsdc,
        currency: 'USDC',
        status: 'DEMO_COMPLETED',
        createdAt: authResult.authorizedAt,
        network: authResult.network,
        voiceId: synthesizedVoice.voiceId,
        voiceName: synthesizedVoice.voiceName,
        durationSeconds: synthesizedVoice.durationSeconds,
        mode: 'DEMO',
      });

      setPhase('completed');
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      const message =
        err instanceof Error
          ? err.message
          : 'Simulated x402 authorization failed. No balance was deducted.';
      setErrorMessage(message);
      setPhase('failed');

      const voiceProfile = services.voice.getVoiceById(selectedVoiceId);
      addTransaction({
        id: generateDemoId('demo_tx'),
        txHashPlaceholder: generateDemoId('DEMO_FAIL'),
        question: question.trim(),
        answerSummary: message,
        amountUsdc: QUESTION_PRICE_USDC,
        currency: 'USDC',
        status: 'DEMO_FAILED',
        createdAt: new Date().toISOString(),
        network: settings.network,
        voiceId: voiceProfile.id,
        voiceName: voiceProfile.name,
        durationSeconds: 0,
        mode: 'DEMO',
      });
    } finally {
      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current);
        settleTimerRef.current = null;
      }
    }
  };

  const handleResetQuestion = () => {
    setQuestion('');
    setValidationError(null);
    setErrorMessage(null);
    setQuote(null);
    setAuthorization(null);
    setAnswer(null);
    setVoiceResult(null);
    setPhase('idle');
  };

  const recentCompleted = transactions
    .filter((t) => t.status === 'DEMO_COMPLETED')
    .slice(0, 2);

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
      {/* Workspace header */}
      <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="font-mono text-xs uppercase tracking-wider text-accent">AI Voice Workspace</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink-primary sm:text-3xl">
            Ask once. Pay {formatUsdc(QUESTION_PRICE_USDC)}.
          </h1>
          <p className="mt-1.5 text-xs text-ink-secondary">
            Simulated {formatNetworkLabel(settings.network)} environment · Responses and audio are
            generated locally in DEMO mode.
          </p>
        </div>

        <div className="flex items-center gap-3 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-canvas-elevated px-3 py-1.5 text-ink-secondary">
            <ShieldCheck className="h-3.5 w-3.5 text-accent" />
            <span>x402 V2 Demo</span>
          </span>
          <Link
            to="/history"
            className="inline-flex items-center gap-1 rounded-lg border border-border-subtle bg-canvas-elevated px-3 py-1.5 text-ink-secondary transition-colors hover:border-border hover:text-ink-primary"
          >
            <Clock className="h-3.5 w-3.5" />
            <span>History ({transactions.length})</span>
          </Link>
        </div>
      </div>

      {/* Main composer + payment status + answer */}
      <div className="space-y-6">
        <QuestionComposer
          question={question}
          onChangeQuestion={(val) => {
            setQuestion(val);
            if (validationError) setValidationError(null);
            if (phase === 'review_required' || phase === 'wallet_required') {
              setPhase('idle');
              setQuote(null);
            }
          }}
          selectedVoiceId={selectedVoiceId}
          voices={voices}
          onChangeVoice={setSelectedVoiceId}
          onSubmitQuestion={handleReviewQuestion}
          disabled={isBusy}
          submitting={requestingQuote}
          validationError={validationError}
        />

        <PaymentStatusCard
          phase={phase}
          question={question.trim()}
          quote={quote}
          authorization={authorization}
          wallet={wallet}
          errorMessage={errorMessage}
          simulateFailure={simulateFailure}
          onToggleSimulateFailure={setSimulateFailure}
          onConnectWallet={handleConnectFromReview}
          onAuthorizePayment={handleAuthorizeAndExecute}
          onCancelReview={() => {
            abortControllerRef.current?.abort();
            setPhase('idle');
            setQuote(null);
            setErrorMessage(null);
          }}
        />

        {answer && voiceResult && (
          <AnswerPanel
            answer={answer}
            voiceResult={voiceResult}
            autoPlay={settings.playback.autoPlayResponses}
            onNewQuestion={handleResetQuestion}
          />
        )}

        {/* Empty state / recent demo context when idle */}
        {phase === 'idle' && !answer && recentCompleted.length > 0 && (
          <section className="pt-4">
            <div className="flex items-center justify-between border-b border-border-subtle pb-2.5">
              <h2 className="text-xs font-medium uppercase tracking-wider text-ink-muted">
                Recent Demo Queries
              </h2>
              <Link
                to="/history"
                className="inline-flex items-center gap-1 text-xs text-ink-secondary hover:text-ink-primary"
              >
                View all
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {recentCompleted.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setQuestion(item.question)}
                  className="group flex flex-col justify-between rounded-xl border border-border-subtle bg-canvas-elevated p-4 text-left transition-colors hover:border-border"
                >
                  <p className="line-clamp-2 text-xs font-medium leading-relaxed text-ink-primary group-hover:text-white">
                    {item.question}
                  </p>
                  <div className="mt-3 flex items-center justify-between text-[11px] text-ink-muted">
                    <span>{item.voiceName} · DEMO</span>
                    <span className="font-mono text-ink-secondary">
                      {formatUsdc(item.amountUsdc)}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
