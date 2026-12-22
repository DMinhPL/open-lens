import MemberPage from "@/feature/pm/members/member-page";
export default async function Page({ params }: { params: Promise<{ id: string }> }) { const { id } = await params; return <MemberPage member={decodeURIComponent(id)} />; }
