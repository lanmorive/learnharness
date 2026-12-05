"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BarChart3Icon, CheckCircle2Icon, CircleAlertIcon, CompassIcon, PencilIcon, TargetIcon } from "lucide-react";
import { SidebarToggle } from "@/components/sidebar";
import type { LearningProgress, LearningStatus, LearningTopicProgress, LearningProgressView } from "@/src/core";

const STATUS: Record<LearningStatus, { label: string; className: string }> = {
	mastered: { label: "Освоено", className: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" },
	inProgress: { label: "В работе", className: "bg-sky-500/15 text-sky-700 dark:text-sky-300" },
	needsReview: { label: "На повтор", className: "bg-amber-500/15 text-amber-800 dark:text-amber-300" },
	notStarted: { label: "Ещё не было", className: "bg-muted text-muted-foreground" },
};

function percent(numerator: number, denominator: number): string {
	return denominator === 0 ? "—" : String(Math.round((numerator / denominator) * 100)) + "%";
}

function Metric({ label, value, detail, icon }: { label: string; value: string | number; detail: string; icon: ReactNode }) {
	return <div className="rounded-2xl border bg-card p-4 shadow-sm"><div className="flex items-start justify-between gap-3"><div><p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p><p className="mt-2 text-3xl font-semibold tracking-tight">{value}</p></div><span className="rounded-xl bg-muted p-2 text-muted-foreground">{icon}</span></div><p className="mt-2 text-sm text-muted-foreground">{detail}</p></div>;
}

function TopicList({ title, topics, empty }: { title: string; topics: LearningTopicProgress[]; empty: string }) {
	return <section className="rounded-2xl border bg-card p-5"><div className="mb-4 flex items-center justify-between gap-3"><h2 className="font-medium">{title}</h2><span className="text-sm text-muted-foreground">{topics.length}</span></div>{topics.length === 0 ? <p className="text-sm text-muted-foreground">{empty}</p> : <ul className="space-y-2">{topics.slice(0, 6).map((topic) => <li key={topic.id} className="rounded-xl bg-muted/50 px-3 py-2.5"><div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="truncate text-sm font-medium">{topic.name}</p><p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{topic.statement}</p></div><span className={"shrink-0 rounded-full px-2 py-0.5 text-[11px] " + STATUS[topic.status].className}>{STATUS[topic.status].label}</span></div></li>)}</ul>}</section>;
}

function ChatScope({ view }: { view: LearningProgressView }) {
	const router = useRouter();
	const [editing, setEditing] = useState(false);
	const [title, setTitle] = useState(view.selectedTitle ?? "");
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState("");
	useEffect(() => { setTitle(view.selectedTitle ?? ""); setEditing(false); setError(""); }, [view.selectedChatId, view.selectedTitle]);
	if (!view.selectedChatId) return null;
	const save = async () => {
		const next = title.trim();
		if (!next || next === view.selectedTitle) { setEditing(false); return; }
		setSaving(true);
		setError("");
		try {
			const response = await fetch("/api/chats/" + encodeURIComponent(view.selectedChatId!), { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: next }) });
			const body = await response.json().catch(() => null) as { title?: string; error?: string } | null;
			if (!response.ok || !body?.title) throw new Error(body?.error || "Не удалось переименовать чат.");
			window.dispatchEvent(new CustomEvent("lh:chat-renamed", { detail: { id: view.selectedChatId, title: body.title } }));
			setTitle(body.title);
			setEditing(false);
			router.refresh();
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : "Не удалось переименовать чат.");
		} finally { setSaving(false); }
	};
	return <section className="mb-6 rounded-2xl border bg-card p-4"><div className="flex flex-col gap-3 sm:flex-row sm:items-end"><label className="flex min-w-0 flex-1 flex-col gap-1.5 text-sm"><span className="text-xs uppercase tracking-wide text-muted-foreground">Практический чат</span><select value={view.selectedChatId} onChange={(event) => router.push("/progress?chatId=" + encodeURIComponent(event.target.value))} className="h-10 rounded-lg border bg-background px-3 text-sm outline-none focus:border-primary"><option value={view.selectedChatId}>{view.selectedTitle}</option>{view.sessions.filter((session) => session.id !== view.selectedChatId).map((session) => <option key={session.id} value={session.id}>{session.title}</option>)}</select></label><div className="min-w-0 flex-1"><span className="text-xs uppercase tracking-wide text-muted-foreground">Название трека</span>{editing ? <div className="mt-1.5 flex gap-2"><input autoFocus value={title} onChange={(event) => setTitle(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") void save(); if (event.key === "Escape") { setTitle(view.selectedTitle ?? ""); setEditing(false); } }} className="h-10 min-w-0 flex-1 rounded-lg border bg-background px-3 text-sm outline-none focus:border-primary" /><button type="button" onClick={() => void save()} disabled={saving} className="rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground disabled:opacity-60">{saving ? "…" : "Сохранить"}</button></div> : <button type="button" onClick={() => setEditing(true)} className="mt-1.5 flex h-10 max-w-full items-center gap-2 rounded-lg px-2 text-left text-sm font-medium transition-colors hover:bg-accent"><span className="truncate">{view.selectedTitle}</span><PencilIcon className="size-3.5 shrink-0 text-muted-foreground" /></button>}{error && <p className="mt-1 text-xs text-destructive">{error}</p>}</div></div></section>;
}

function Metrics({ progress }: { progress: LearningProgress }) {
	const review = progress.topics.filter((topic) => topic.status === "needsReview");
	const working = progress.topics.filter((topic) => topic.status === "inProgress");
	const untouched = progress.topics.filter((topic) => topic.status === "notStarted");
	return <><section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Metric label="Покрытие" value={percent(progress.coveredTopics, progress.totalTopics)} detail={String(progress.coveredTopics) + " из " + String(progress.totalTopics) + " тем уже были в практике"} icon={<TargetIcon className="size-5" />} /><Metric label="Освоено" value={progress.masteredTopics} detail="последняя задача решена без подсказки" icon={<CheckCircle2Icon className="size-5" />} /><Metric label="На повтор" value={progress.needsReviewTopics} detail="последняя попытка не закрыла тему или назначен ретест" icon={<CircleAlertIcon className="size-5" />} /><Metric label="Осталось" value={progress.remainingTopics} detail="тем до уверенного освоения" icon={<CompassIcon className="size-5" />} /></section><section className="mt-5 grid gap-5 lg:grid-cols-[1.15fr_0.85fr]"><div className="rounded-2xl border bg-card p-5"><div className="flex items-baseline justify-between gap-3"><div><h2 className="font-medium">Путь к покрытию</h2><p className="mt-1 text-sm text-muted-foreground">{progress.completedProblems} завершённых задач в этом чате</p></div><strong className="text-2xl">{percent(progress.masteredTopics, progress.totalTopics)}</strong></div><div className="mt-5 flex h-3 overflow-hidden rounded-full bg-muted"><div className="bg-emerald-500" style={{ width: String(progress.totalTopics ? (progress.masteredTopics / progress.totalTopics) * 100 : 0) + "%" }} /><div className="bg-sky-500" style={{ width: String(progress.totalTopics ? (progress.inProgressTopics / progress.totalTopics) * 100 : 0) + "%" }} /><div className="bg-amber-500" style={{ width: String(progress.totalTopics ? (progress.needsReviewTopics / progress.totalTopics) * 100 : 0) + "%" }} /></div><div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted-foreground"><span><i className="mr-1 inline-block size-2 rounded-full bg-emerald-500" />Освоено: {progress.masteredTopics}</span><span><i className="mr-1 inline-block size-2 rounded-full bg-sky-500" />В работе: {progress.inProgressTopics}</span><span><i className="mr-1 inline-block size-2 rounded-full bg-amber-500" />На повтор: {progress.needsReviewTopics}</span><span><i className="mr-1 inline-block size-2 rounded-full bg-muted-foreground/40" />Не начато: {untouched.length}</span></div></div><div className="rounded-2xl border bg-card p-5"><h2 className="font-medium">Качество решений</h2><p className="mt-1 text-sm text-muted-foreground">Доля задач, решённых без подсказки</p><p className="mt-5 text-4xl font-semibold tracking-tight">{progress.directSolutionRate === null ? "—" : percent(progress.directSolutions, progress.completedProblems)}</p><p className="mt-2 text-sm text-muted-foreground">{progress.directSolutions} из {progress.completedProblems} завершённых задач</p></div></section><section className="mt-5 grid gap-5 lg:grid-cols-3"><TopicList title="На повтор" topics={review} empty="Тем, требующих повторения, пока нет." /><TopicList title="Закрепить" topics={working} empty="Нет тем, решённых только с подсказками." /><TopicList title="Ещё не начато" topics={untouched} empty="Все темы этого чата уже были в практике." /></section></>;
}

export function ProgressDashboard({ view }: { view: LearningProgressView }) {
	const noSessions = view.sessions.length === 0;
	const noTopics = !noSessions && view.progress.totalTopics === 0;
	return <main className="min-h-dvh overflow-y-auto bg-muted/30"><div className="mx-auto w-full max-w-6xl px-4 py-5 sm:px-7 sm:py-8"><header className="mb-8 flex items-start gap-3"><SidebarToggle /><div><div className="flex items-center gap-2 text-muted-foreground"><BarChart3Icon className="size-4" /><span className="text-xs uppercase tracking-[0.16em]">Learning dashboard</span></div><h1 className="mt-2 text-3xl font-semibold tracking-tight">Прогресс</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">Показатели относятся только к выбранному практическому чату. Темы других чатов в расчёт не попадают.</p></div></header>{noSessions ? <section className="rounded-2xl border bg-card p-8 text-center"><CompassIcon className="mx-auto size-8 text-muted-foreground" /><h2 className="mt-4 text-lg font-medium">Практических чатов пока нет</h2><p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted-foreground">Создайте практику — здесь появится её отдельный трек, темы и прогресс.</p><Link href="/chat/new?mode=practice" className="mt-5 inline-flex rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground">Начать практику</Link></section> : <><ChatScope view={view} />{noTopics ? <section className="rounded-2xl border bg-card p-8 text-center"><TargetIcon className="mx-auto size-8 text-muted-foreground" /><h2 className="mt-4 text-lg font-medium">В этом чате ещё нет отмеченных тем</h2><p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted-foreground">Следующая задача с привязкой к теме появится здесь автоматически. Другие чаты не будут добавлены в расчёт.</p></section> : <Metrics progress={view.progress} />}</>}</div></main>;
}
