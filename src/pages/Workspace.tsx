import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { AnswerPanel } from '../components/chat/AnswerPanel';
import { QuestionComposer } from '../components/chat/QuestionComposer';
import { PaymentStatusCard } from '../components/payment/PaymentStatusCard';
import { useApp } from '../hooks/useAppContext';
import {
  selectAIAnswerService,
  selectVoiceSynthesisService,
  services,
} from '../services';
import {
  isFacilitatorBackedX402Quote,
  PostSettlementExecutionError,
  requestX402DevnetQuote,
  signX402DevnetPaymentHeader,
  submitSignedX402Ask,
  type X402QuoteEnvelope,
} from '../services/payments/x402ClientService';
import {
  AIAnswerResult,
  PaymentAuthorizationResult,
  PaymentPhase,
  PaymentQuote,
  SynthesizedVoiceResult,
} from '../types';
import {
  formatDuration,
  formatNetworkLabel,
  formatUsdc,
  generateDemoId,
  QUESTION_PRICE_USDC,
} from '../utils/format';

interface WorkspaceRouteState {
  prefillQuestion?: string;
}

export const Workspace: React.FC = () => {
  const location = useLocation();
  const {
    settings,
    wallet,
    backendCapabilities,
    transactions,
    connectWallet,
    connectRealPhantomWallet,
    refreshDevnetBalances,
    getActivePhantomSigner,
    deductDemoBalance,
    updateAiProviderMode,
    updatePaymentRailMode,
    addTransaction,
  } = useApp();

  const backendReachable = Boolean(backendCapabilities?.reachable);
  const backendLiveSettlementEnabled =
    backendReachable &&
    (backendCapabilities?.config?.features.livePaymentsEnabled === true ||
      backendCapabilities?.health?.subsystemModes?.payments === 'LIVE');

  const voices = services.voice.listVoices();
  const [question, setQuestion] = useState('');
  const [selectedVoiceId, setSelectedVoiceId] = useState(settings.defaultVoiceId);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [requestingQuote, setRequestingQuote] = useState(false);
  const [regeneratingVoice, setRegeneratingVoice] = useState(false);

  const [phase, setPhase] = useState<PaymentPhase>('idle');
  const [quote, setQuote] = useState<PaymentQuote | null>(null);
  const [x402Envelope, setX402Envelope] = useState<X402QuoteEnvelope | null>(null);
  const [authorization, setAuthorization] = useState<PaymentAuthorizationResult | null>(null);
  const [answer, setAnswer] = useState<AIAnswerResult | null>(null);
  const [voiceResult, setVoiceResult] = useState<SynthesizedVoiceResult | null>(null);
  const [audioNotice, setAudioNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [simulateFailure, setSimulateFailure] = useState(false);

  const abortControllerRef = useRef<AbortController | null>(null);
  const settleTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setSelectedVoiceId(settings.defaultVoiceId);
  }, [settings.defaultVoiceId]);

  // Accept prefilled question dispatched from Quick Ask (Cmd+K) or Ledger
  useEffect(() => {
    const routeState = location.state as WorkspaceRouteState | null;
    if (routeState?.prefillQuestion) {
      setQuestion(routeState.prefillQuestion);
      setValidationError(null);
      setPhase('idle');
      setQuote(null);
      setAnswer(null);
      setVoiceResult(null);
      window.history.replaceState({}, '');
    }
  }, [location.state]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current);
      }
    };
  }, []);

  const usageInsights = useMemo(() => {
    const demoSettled = transactions.filter((t) => t.status === 'DEMO_COMPLETED');
    const liveSettled = transactions.filter((t) => t.status === 'LIVE_COMPLETED');
    const allSettled = [...demoSettled, ...liveSettled];
    const demoSpend = demoSettled.reduce((sum, item) => sum + item.amountUsdc, 0);
    const liveSpend = liveSettled.reduce((sum, item) => sum + item.amountUsdc, 0);
    const avgDuration =
      allSettled.length > 0
        ? Math.round(
            allSettled.reduce((sum, item) => sum + item.durationSeconds, 0) /
              allSettled.length
          )
        : 0;
    return {
      demoSettledCount: demoSettled.length,
      liveSettledCount: liveSettled.length,
      demoSpend,
      liveSpend,
      avgDuration,
    };
  }, [transactions]);

  const isBusy =
    requestingQuote ||
    regeneratingVoice ||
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
      setValidationError('Please enter a more specific question (minimum 8 characters).');
      return;
    }
    if (trimmed.length > 1000) {
      setValidationError('Please keep your question within 1,000 characters.');
      return;
    }

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setValidationError(null);
    setErrorMessage(null);
    setAudioNotice(null);
    setAnswer(null);
    setVoiceResult(null);
    setAuthorization(null);
    setX402Envelope(null);
    setRequestingQuote(true);

    const isLivePaymentRail = settings.paymentRailMode === 'LIVE';

    try {
      if (isLivePaymentRail) {
        const envelope = await requestX402DevnetQuote({
          question: trimmed,
          signal: controller.signal,
        });
        setX402Envelope(envelope);
        setQuote({
          ...envelope.quote,
          atomicAmount: envelope.atomicAmount,
          caip2NetworkId: 'solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1',
          assetMint: envelope.asset,
          feePayer: envelope.feePayer,
          recipientConfigured: envelope.recipientConfigured,
          liveSettlementEnabled: envelope.liveSettlementEnabled,
        });
        setPhase(
          wallet.connected && wallet.mode === 'LIVE' ? 'review_required' : 'wallet_required'
        );
      } else {
        const nextQuote = await services.payments.requestQuote({
          question: trimmed,
          network: 'solana-devnet',
          signal: controller.signal,
        });

        setQuote(nextQuote);
        setPhase(wallet.connected ? 'review_required' : 'wallet_required');
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Could not prepare x402 V2 payment quote. Please try again.'
      );
      setPhase('failed');
    } finally {
      setRequestingQuote(false);
    }
  };

  const handleConnectFromReview = async () => {
    try {
      if (settings.paymentRailMode === 'LIVE') {
        await connectRealPhantomWallet();
      } else {
        await connectWallet();
      }
      setPhase('review_required');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Wallet connection was cancelled or failed.'
      );
      setPhase('failed');
    }
  };

  const handleAuthorizeAndExecute = async (overrideSimulateFailure?: boolean) => {
    if (!quote) return;

    const isLivePayment = isFacilitatorBackedX402Quote(quote, settings.paymentRailMode);

    if (isLivePayment) {
      if (quote.liveSettlementEnabled === false || quote.settlementMode === 'DISABLED') {
        setPhase('review_required');
        setErrorMessage(
          'Live Devnet settlement is currently disabled on this Worker (X402_LIVE_SETTLEMENT_ENABLED=false). No wallet signature or transaction was requested.'
        );
        return;
      }

      let activeWallet = wallet;
      if (!activeWallet.connected || !activeWallet.address || activeWallet.mode !== 'LIVE') {
        activeWallet = await connectRealPhantomWallet();
      }
      const signer = getActivePhantomSigner();
      if (!signer || !x402Envelope) {
        setPhase('failed');
        setErrorMessage('Phantom Devnet signer or x402 V2 quote envelope is not ready.');
        return;
      }

      if (activeWallet.usdcBalance < quote.amountUsdc) {
        setPhase('failed');
        setErrorMessage(
          `Insufficient Solana Devnet USDC balance (${formatUsdc(
            activeWallet.usdcBalance
          )} available; ${formatUsdc(quote.amountUsdc)} required).`
        );
        return;
      }

      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        setErrorMessage(null);
        setAudioNotice(null);
        setPhase('awaiting_signature');

        const { headers: paymentHeaders } = await signX402DevnetPaymentHeader({
          signer,
          paymentRequired: x402Envelope.paymentRequired,
        });

        setPhase('settling_x402');
        const settledResult = await submitSignedX402Ask({
          question: question.trim(),
          voiceId: selectedVoiceId,
          quote,
          payerWalletAddress: activeWallet.address ?? signer.address,
          paymentHeaders,
          signal: controller.signal,
        });

        setAuthorization(settledResult.authorization);
        setAnswer(settledResult.answer);

        let synthesizedVoice: SynthesizedVoiceResult = settledResult.voice;
        if (synthesizedVoice.mode !== 'LIVE' || !synthesizedVoice.audioUrl) {
          // Bundled server TTS fell back or was skipped — attempt standalone ElevenLabs synthesis
          // using the server-issued `liveVoiceReceiptToken` on `settledResult.authorization.paymentProofHeader`
          setPhase('synthesizing_voice');
          const speechText = `${settledResult.answer.summary} ${settledResult.answer.bodyParagraphs.join(' ')}`
            .replace(/\s+/g, ' ')
            .trim();
          try {
            synthesizedVoice = await selectVoiceSynthesisService('LIVE').synthesizeSpeech({
              text: speechText,
              voiceId: selectedVoiceId,
              paymentProof: settledResult.authorization,
              signal: controller.signal,
            });
          } catch (ttsErr) {
            if (ttsErr instanceof DOMException && ttsErr.name === 'AbortError') {
              throw ttsErr;
            }
            const warnText =
              settledResult.voiceWarning?.message ||
              (ttsErr instanceof Error ? ttsErr.message : 'audio unavailable');
            setAudioNotice(
              `ElevenLabs TTS encountered an upstream error (${warnText}). Confirmed Devnet briefing preserved above; player is using preview envelope.`
            );
          }
        } else if (settledResult.voiceWarning?.message) {
          setAudioNotice(settledResult.voiceWarning.message);
        }

        setVoiceResult(synthesizedVoice);
        await refreshDevnetBalances();

        addTransaction({
          id: generateDemoId('live_tx'),
          txHashPlaceholder: settledResult.authorization.transactionId,
          txSignature: settledResult.authorization.transactionId,
          requestId: settledResult.requestId,
          tokenMint: settledResult.authorization.tokenMint,
          caip2Network: 'solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1',
          payerWallet: settledResult.authorization.payerWallet,
          merchantWallet: settledResult.authorization.merchantWallet,
          merchantAssociatedTokenAccount:
            settledResult.authorization.merchantAssociatedTokenAccount,
          question: settledResult.answer.question,
          answerSummary: settledResult.answer.summary,
          answerBody: settledResult.answer.bodyParagraphs,
          amountUsdc: settledResult.authorization.amountUsdc,
          currency: 'USDC',
          status: 'LIVE_COMPLETED',
          createdAt: settledResult.authorization.authorizedAt,
          network: 'solana-devnet',
          voiceId: synthesizedVoice.voiceId,
          voiceName: synthesizedVoice.voiceName,
          durationSeconds: synthesizedVoice.durationSeconds,
          mode: 'LIVE',
        });

        setPhase('completed');
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;

        // If on-chain settlement succeeded before an upstream Gemini failure, preserve the real
        // Solana transaction signature in both UI authorization state and the Transaction Ledger.
        if (err instanceof PostSettlementExecutionError) {
          setAuthorization(err.authorization);
          await refreshDevnetBalances();
          const voiceProfile = services.voice.getVoiceById(selectedVoiceId);
          addTransaction({
            id: generateDemoId('live_tx'),
            txHashPlaceholder: err.authorization.transactionId,
            txSignature: err.authorization.transactionId,
            requestId: err.requestId ?? err.authorization.requestId,
            tokenMint: err.authorization.tokenMint,
            caip2Network: 'solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1',
            payerWallet: err.authorization.payerWallet,
            merchantWallet: err.authorization.merchantWallet,
            merchantAssociatedTokenAccount:
              err.authorization.merchantAssociatedTokenAccount,
            question: question.trim(),
            answerSummary: `On-chain payment settled (${err.authorization.transactionId}), but upstream AI generation failed: ${err.message}`,
            amountUsdc: err.authorization.amountUsdc,
            currency: 'USDC',
            status: 'LIVE_FAILED',
            createdAt: err.authorization.authorizedAt,
            network: 'solana-devnet',
            voiceId: voiceProfile.id,
            voiceName: voiceProfile.name,
            durationSeconds: 0,
            mode: 'LIVE',
          });
          setErrorMessage(err.message);
          setPhase('failed');
          return;
        }

        const message =
          err instanceof Error
            ? err.message
            : 'Solana Devnet x402 authorization or settlement did not complete.';
        setErrorMessage(message);
        setPhase('failed');
      }
      return;
    }

    let activeWallet = wallet;
    if (!activeWallet.connected || !activeWallet.address) {
      activeWallet = await connectWallet();
    }
    if (!activeWallet.address) return;

    if (activeWallet.mode === 'DEMO' && activeWallet.usdcBalance < QUESTION_PRICE_USDC) {
      setPhase('failed');
      setErrorMessage(
        'Insufficient simulated Devnet USDC balance. Open the wallet menu in the top bar and click "Top Up" to reset your demo balance.'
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
      setAudioNotice(null);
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

      setPhase('generating_answer');
      const activeAiService = selectAIAnswerService(settings.aiProviderMode);
      const generatedAnswer = await activeAiService.generateAnswer({
        question: question.trim(),
        paymentProof: authResult,
        voiceId: selectedVoiceId,
        signal: controller.signal,
      });
      setAnswer(generatedAnswer);

      setPhase('synthesizing_voice');
      const speechText = `${generatedAnswer.summary} ${generatedAnswer.bodyParagraphs.join(' ')}`
        .replace(/\s+/g, ' ')
        .trim();

      let synthesizedVoice: SynthesizedVoiceResult;
      if (
        generatedAnswer.bundledVoice &&
        generatedAnswer.bundledVoice.mode === 'LIVE' &&
        generatedAnswer.bundledVoice.audioUrl
      ) {
        // Bundled server-side ElevenLabs MP3 audio succeeded in the same request
        synthesizedVoice = generatedAnswer.bundledVoice;
      } else if (settings.aiProviderMode === 'LIVE') {
        // Guarantee initial LIVE Ask attempts standalone ElevenLabs TTS before ever falling back to DEMO
        try {
          synthesizedVoice = await selectVoiceSynthesisService('LIVE').synthesizeSpeech({
            text: speechText,
            voiceId: selectedVoiceId,
            paymentProof: authResult,
            signal: controller.signal,
          });
        } catch (ttsErr) {
          if (ttsErr instanceof DOMException && ttsErr.name === 'AbortError') {
            throw ttsErr;
          }
          const ttsMessage =
            generatedAnswer.voiceWarning?.message ||
            (ttsErr instanceof Error
              ? ttsErr.message
              : 'ElevenLabs neural speech synthesis failed.');
          setAudioNotice(
            `ElevenLabs TTS could not render neural audio (${ttsMessage}). Your LIVE Gemini answer is preserved above; player is running in honest DEMO preview mode.`
          );
          synthesizedVoice =
            generatedAnswer.bundledVoice ??
            (await selectVoiceSynthesisService('DEMO').synthesizeSpeech({
              text: speechText,
              voiceId: selectedVoiceId,
              signal: controller.signal,
            }));
        }
      } else {
        const activeVoiceService = selectVoiceSynthesisService('DEMO');
        synthesizedVoice = await activeVoiceService.synthesizeSpeech({
          text: speechText,
          voiceId: selectedVoiceId,
          paymentProof: authResult,
          signal: controller.signal,
        });
      }
      setVoiceResult(synthesizedVoice);

      // Deduct simulated demo balance only after answer + voice complete cleanly
      deductDemoBalance(authResult.amountUsdc);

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
        // Payment settlement remains strictly DEMO in Phase 2C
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

  // Re-synthesize existing answer with currently selected voice profile (0.00 USDC; cached per voice + text)
  const handleRegenerateVoice = async () => {
    if (!answer || regeneratingVoice) return;
    setRegeneratingVoice(true);
    setErrorMessage(null);
    setAudioNotice(null);
    try {
      const speechText = `${answer.summary} ${answer.bodyParagraphs.join(' ')}`
        .replace(/\s+/g, ' ')
        .trim();
      const shouldUseLiveVoice =
        (settings.aiProviderMode === 'LIVE' || authorization?.mode === 'LIVE') &&
        Boolean(authorization?.paymentProofHeader);
      const activeVoiceService = selectVoiceSynthesisService(
        shouldUseLiveVoice ? 'LIVE' : 'DEMO'
      );
      const nextVoice = await activeVoiceService.synthesizeSpeech({
        text: speechText,
        voiceId: selectedVoiceId,
        paymentProof: authorization ?? undefined,
      });
      setVoiceResult(nextVoice);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Could not synthesize voice with the selected channel.';
      setAudioNotice(message);
    } finally {
      setRegeneratingVoice(false);
    }
  };

  const handleResetQuestion = () => {
    abortControllerRef.current?.abort();
    setQuestion('');
    setValidationError(null);
    setErrorMessage(null);
    setAudioNotice(null);
    setQuote(null);
    setAuthorization(null);
    setAnswer(null);
    setVoiceResult(null);
    setPhase('idle');
  };

  const recentCompleted = transactions
    .filter((t) => t.status === 'LIVE_COMPLETED' || t.status === 'DEMO_COMPLETED')
    .slice(0, 3);

  const studioSubtitle =
    settings.paymentRailMode === 'LIVE' && backendLiveSettlementEnabled
      ? 'Solana Devnet x402 V2 LIVE USDC settlement, Google Gemini AI, and ElevenLabs Neural TTS active.'
      : settings.paymentRailMode === 'LIVE' && !backendLiveSettlementEnabled
        ? backendReachable
          ? 'Devnet x402 V2 HTTP 402 quote review active; Worker live USDC settlement is currently disabled (X402_LIVE_SETTLEMENT_ENABLED=false).'
          : 'Devnet x402 V2 HTTP 402 quote review selected; checking Worker settlement status (/api/config)...'
        : settings.aiProviderMode === 'LIVE'
          ? 'LIVE Google Gemini AI & ElevenLabs Neural TTS active via Cloudflare Worker secrets. x402 payment rail is set to DEMO mode (0.00 real USDC charged).'
          : 'Simulated x402 V2 settlement, Gemini briefing synthesis, and ElevenLabs voice mastering.';

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
      {/* Studio Header + Usage Insights Strip */}
      <div className="border-b border-border pb-6">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.16em] text-accent">
              AUDIO BRIEFING STUDIO // {formatNetworkLabel(settings.network).toUpperCase()}
            </p>
            <h1 className="mt-2 font-display text-3xl font-semibold tracking-[-0.025em] text-ink-primary sm:text-4xl">
              Ask once. Settle {formatUsdc(QUESTION_PRICE_USDC)}.
            </h1>
          </div>

          <p className="max-w-sm text-xs leading-relaxed text-ink-secondary">
            {studioSubtitle}{' '}
            Press <kbd className="border border-border px-1 font-mono text-[10px]">⌘K</kbd> anytime
            for Quick Ask.
          </p>
        </div>

        {/* Explicit DEMO vs LIVE Gemini + ElevenLabs Engine Selector */}
        <div className="mt-5 grid gap-3 lg:grid-cols-2">
          <div className="flex flex-col justify-between gap-3 border border-border-subtle bg-canvas-elevated px-4 py-3 sm:flex-row sm:items-center">
            <div className="space-y-0.5">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                AI &amp; VOICE ENGINE // GEMINI + ELEVENLABS
              </p>
              <p className="text-xs text-ink-secondary">
                {settings.aiProviderMode === 'LIVE'
                  ? 'Server-side Google Gemini + ElevenLabs TTS active.'
                  : 'Local deterministic DEMO responses & waveform active.'}
              </p>
            </div>

            <div
              role="group"
              aria-label="Select AI and voice synthesis engine"
              className="inline-flex shrink-0 border border-border bg-canvas p-0.5 font-mono text-[11px]"
            >
              <button
                type="button"
                disabled={isBusy}
                onClick={() => updateAiProviderMode('DEMO')}
                className={`px-3 py-1.5 uppercase tracking-wider transition-colors disabled:opacity-50 ${
                  settings.aiProviderMode === 'DEMO'
                    ? 'bg-canvas-elevated font-semibold text-signal-amber border border-border-strong'
                    : 'text-ink-muted hover:text-ink-primary'
                }`}
              >
                DEMO AI
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => updateAiProviderMode('LIVE')}
                className={`px-3 py-1.5 uppercase tracking-wider transition-colors disabled:opacity-50 ${
                  settings.aiProviderMode === 'LIVE'
                    ? 'bg-accent font-semibold text-canvas'
                    : 'text-ink-muted hover:text-ink-primary'
                }`}
              >
                LIVE AI + Voice
              </button>
            </div>
          </div>

          <div className="flex flex-col justify-between gap-3 border border-border-subtle bg-canvas-elevated px-4 py-3 sm:flex-row sm:items-center">
            <div className="space-y-0.5">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                x402 V2 PAYMENT RAIL // SOLANA DEVNET
              </p>
              <p className="text-xs text-ink-secondary">
                {settings.paymentRailMode === 'LIVE'
                  ? backendLiveSettlementEnabled
                    ? 'LIVE Solana Devnet x402 V2 settlement enabled (0.20 USDC).'
                    : backendReachable
                      ? 'HTTP 402 quote review active · Worker settlement disabled (DEMO safe).'
                      : 'HTTP 402 quote review selected · Verifying Worker settlement state...'
                  : 'Simulated DEMO x402 ticket active (0.00 real USDC charged).'}
              </p>
            </div>

            <div
              role="group"
              aria-label="Select x402 payment rail mode"
              className="inline-flex shrink-0 border border-border bg-canvas p-0.5 font-mono text-[11px]"
            >
              <button
                type="button"
                disabled={isBusy}
                onClick={() => {
                  updatePaymentRailMode('DEMO');
                  if (phase === 'review_required' || phase === 'wallet_required') {
                    setPhase('idle');
                    setQuote(null);
                  }
                }}
                className={`px-3 py-1.5 uppercase tracking-wider transition-colors disabled:opacity-50 ${
                  settings.paymentRailMode !== 'LIVE'
                    ? 'bg-canvas-elevated font-semibold text-signal-amber border border-border-strong'
                    : 'text-ink-muted hover:text-ink-primary'
                }`}
              >
                DEMO Pay
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => {
                  updatePaymentRailMode('LIVE');
                  if (phase === 'review_required' || phase === 'wallet_required') {
                    setPhase('idle');
                    setQuote(null);
                  }
                }}
                className={`px-3 py-1.5 uppercase tracking-wider transition-colors disabled:opacity-50 ${
                  settings.paymentRailMode === 'LIVE'
                    ? 'bg-accent font-semibold text-canvas'
                    : 'text-ink-muted hover:text-ink-primary'
                }`}
              >
                Devnet x402 V2
              </button>
            </div>
          </div>
        </div>

        {/* Usage Telemetry Bar */}
        <div className="mt-6 grid grid-cols-2 divide-x divide-border-subtle border border-border-subtle bg-canvas-elevated sm:grid-cols-4">
          <div className="px-4 py-3">
            <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
              On-Chain Settled
            </p>
            <p className="mt-0.5 font-mono text-sm font-semibold text-accent">
              {usageInsights.liveSettledCount}{' '}
              <span className="text-[10px] font-normal text-ink-muted">
                ({formatUsdc(usageInsights.liveSpend)})
              </span>
            </p>
          </div>
          <div className="px-4 py-3">
            <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
              Simulated (Demo)
            </p>
            <p className="mt-0.5 font-mono text-sm font-semibold text-signal-amber">
              {usageInsights.demoSettledCount}{' '}
              <span className="text-[10px] font-normal text-ink-muted">
                ({formatUsdc(usageInsights.demoSpend)})
              </span>
            </p>
          </div>
          <div className="border-t border-border-subtle px-4 py-3 sm:border-t-0">
            <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
              Avg Audio Length
            </p>
            <p className="mt-0.5 font-mono text-sm font-semibold text-ink-primary">
              {usageInsights.avgDuration > 0 ? formatDuration(usageInsights.avgDuration) : '—'}
            </p>
          </div>
          <div className="border-t border-border-subtle px-4 py-3 sm:border-t-0 flex items-center justify-between">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                Audit Log
              </p>
              <Link
                to="/history"
                className="mt-0.5 inline-flex items-center gap-1 font-mono text-xs text-ink-primary hover:text-accent"
              >
                <span>{transactions.length} entries</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Main Studio Workflow */}
      <div className="mt-8 space-y-8">
        <PaymentStatusCard
          phase={phase}
          paymentRailMode={settings.paymentRailMode ?? 'DEMO'}
          backendLiveSettlementEnabled={
            backendReachable ? backendLiveSettlementEnabled : undefined
          }
          aiMode={settings.aiProviderMode}
          voiceMode={voiceResult?.mode ?? settings.aiProviderMode}
          question={question.trim()}
          quote={quote}
          authorization={authorization}
          wallet={wallet}
          errorMessage={errorMessage}
          simulateFailure={simulateFailure}
          onToggleSimulateFailure={setSimulateFailure}
          onConnectWallet={handleConnectFromReview}
          onAuthorizePayment={handleAuthorizeAndExecute}
          onSwitchToDemoPayment={() => {
            updatePaymentRailMode('DEMO');
            setPhase('idle');
            setQuote(null);
            setX402Envelope(null);
          }}
          onCancelReview={() => {
            abortControllerRef.current?.abort();
            setPhase('idle');
            setQuote(null);
            setX402Envelope(null);
            setErrorMessage(null);
          }}
        />

        {answer && voiceResult && (
          <AnswerPanel
            answer={answer}
            voiceResult={voiceResult}
            audioNotice={audioNotice}
            autoPlay={settings.playback.autoPlayResponses}
            regeneratingVoice={regeneratingVoice}
            onRegenerateVoice={handleRegenerateVoice}
            onNewQuestion={handleResetQuestion}
          />
        )}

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

        {/* Recent Briefings Ledger Strip */}
        {phase === 'idle' && !answer && recentCompleted.length > 0 && (
          <section aria-label="Recent Briefings" className="pt-2">
            <div className="flex items-center justify-between border-b border-border-subtle pb-2.5">
              <h2 className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                RECENT SETTLED BRIEFINGS // RELOAD INTO COMPOSER
              </h2>
              <Link
                to="/history"
                className="inline-flex items-center gap-1 font-mono text-xs text-ink-secondary hover:text-accent"
              >
                Full Ledger
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="divide-y divide-border-subtle border-b border-border-subtle">
              {recentCompleted.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setQuestion(item.question);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="group flex w-full flex-col justify-between gap-2 py-3.5 text-left transition-colors hover:bg-canvas-elevated/70 sm:flex-row sm:items-center sm:px-2"
                >
                  <p className="min-w-0 flex-1 truncate text-sm text-ink-primary group-hover:text-accent transition-colors">
                    {item.question}
                  </p>
                  <div className="flex shrink-0 items-center gap-4 font-mono text-[11px] text-ink-muted">
                    <span
                      className={
                        item.status === 'LIVE_COMPLETED'
                          ? 'text-accent font-semibold'
                          : 'text-signal-amber'
                      }
                    >
                      {item.status === 'LIVE_COMPLETED' ? 'ON-CHAIN' : 'DEMO'}
                    </span>
                    <span>{item.voiceName}</span>
                    <span>{formatDuration(item.durationSeconds)}</span>
                    <span className="text-ink-secondary">{formatUsdc(item.amountUsdc)}</span>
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
