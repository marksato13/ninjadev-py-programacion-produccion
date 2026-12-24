"use client";

/** El acceso o la sesión no se pudieron comprobar: casi siempre, porque la API no responde. */
export default function ErrorPage() {
  return (
    <main className="outside">
      <section className="card message" role="alert">
        <h1>El servidor no responde</h1>
        <p>Lo que ya guardaste no se pierde. Prueba en un momento; si sigue igual, avisa a quien administra el sistema.</p>
        <div className="row"><button type="button" className="btn primary" onClick={() => location.reload()}>Volver a intentarlo</button></div>
      </section>
    </main>
  );
}
