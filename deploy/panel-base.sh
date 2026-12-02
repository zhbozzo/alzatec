#!/usr/bin/env bash
# Base de datos del panel de agenda. Lo corre Lorenzo UNA vez en Cloud Shell (proyecto alzatec):
#   bash <(curl -s https://raw.githubusercontent.com/zhbozzo/alzatec/claude/automatizacion-empresa-papa-1a1tca/deploy/panel-base.sh)
# Crea la base Firestore en Santiago, una cuenta para el panel (solo lee y escribe la base) y deja su llave
# guardada como secreto (panel-sa-key) sin mostrarla. Se puede correr de nuevo: lo que ya existe se salta.
set -euo pipefail
P=alzatec
gcloud config set project $P >/dev/null
gcloud services enable firestore.googleapis.com secretmanager.googleapis.com --project $P
gcloud firestore databases describe --database="(default)" --project $P >/dev/null 2>&1 ||
  gcloud firestore databases create --location=southamerica-west1 --type=firestore-native --project $P
gcloud iam service-accounts describe panel-agenda@$P.iam.gserviceaccount.com --project $P >/dev/null 2>&1 ||
  gcloud iam service-accounts create panel-agenda --display-name "Panel de agenda (Vercel)" --project $P
for m in serviceAccount:panel-agenda@$P.iam.gserviceaccount.com serviceAccount:clasificador@$P.iam.gserviceaccount.com \
         serviceAccount:claude-operador@$P.iam.gserviceaccount.com; do
  gcloud projects add-iam-policy-binding $P --member "$m" --role roles/datastore.user --condition=None >/dev/null
done
if ! gcloud secrets describe panel-sa-key --project $P >/dev/null 2>&1; then
  k=$(mktemp); gcloud iam service-accounts keys create "$k" --iam-account panel-agenda@$P.iam.gserviceaccount.com --project $P
  gcloud secrets create panel-sa-key --data-file "$k" --project $P; rm -f "$k"
fi
gcloud secrets add-iam-policy-binding panel-sa-key --project $P \
  --member serviceAccount:claude-operador@$P.iam.gserviceaccount.com --role roles/secretmanager.secretAccessor >/dev/null
echo "Listo: base Firestore, cuenta panel-agenda y su llave guardada (panel-sa-key). Avísale a Claude."
