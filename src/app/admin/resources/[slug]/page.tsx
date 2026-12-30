import { notFound } from "next/navigation";
import { getBuiltInResource, getResource, joinChecks } from "@/lib/resources";
import { AdminResourceEditor } from "@/components/admin-resource-editor";

export default async function AdminResourceEditPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;

  if (slug === "new") {
    return (
      <AdminResourceEditor
        isNew
        hasBuiltIn={false}
        initial={{
          slug: "",
          title: "",
          summary: "",
          unit: "",
          topic: "",
          board: "AQA",
          category: "topic",
          free: false,
          published: true,
          body: "## Key ideas\n- \n\n## Check yourself\nQ: \nA: ",
        }}
      />
    );
  }

  const resource = await getResource(slug, { includeHidden: true });
  if (!resource) notFound();

  return (
    <AdminResourceEditor
      isNew={false}
      hasBuiltIn={Boolean(getBuiltInResource(slug))}
      edited={resource.edited ?? false}
      initial={{
        slug: resource.slug,
        title: resource.title,
        summary: resource.summary,
        unit: resource.unit ?? "",
        topic: resource.topic ?? "",
        board: resource.board,
        category: resource.category,
        free: resource.free,
        published: resource.published !== false,
        body: joinChecks(resource.body, resource.checks),
      }}
    />
  );
}
