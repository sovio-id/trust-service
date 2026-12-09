// Deploys the trust-service image (built and pushed to GHCR by GitHub Actions) to ECS.
//   develop -> staging, main -> production (manual approval)
// The server runs DB migrations on startup, so there is no separate migration step.
//
// Jenkins prerequisites:
//   - agent with aws cli v2, jq and curl, and AWS access to the target account
//     (instance profile or the credentials already configured on the server)
//   - credential `ghcr-read` (username/password: GitHub user + PAT with read:packages)
//     used only to check that the image exists in GHCR before deploying
//   - the TRUST_<ENV>_* environment variables described below
//   - multibranch pipeline for sovio-id/trust-service triggered by the GitHub webhook

// Per-environment ECS settings come from Jenkins environment variables (Manage Jenkins ->
// System -> Global properties, or folder-level properties), so nothing environment-specific
// lives in the repo. Define these for each of STAGING and PRODUCTION:
//   TRUST_<ENV>_AWS_REGION, TRUST_<ENV>_ECS_CLUSTER, TRUST_<ENV>_ECS_SERVICE,
//   TRUST_<ENV>_ECS_TASK_FAMILY, TRUST_<ENV>_ECS_CONTAINER
def targets = [
  develop: [name: 'staging',    prefix: 'TRUST_STAGING'],
  main:    [name: 'production', prefix: 'TRUST_PRODUCTION'],
]

pipeline {
  agent any

  options {
    timeout(time: 45, unit: 'MINUTES')
    disableConcurrentBuilds()
    timestamps()
  }

  parameters {
    string(name: 'IMAGE_TAG', defaultValue: '', description: 'Image tag to deploy. Empty = sha-<short commit> of this build (use to redeploy / roll back to an older tag).')
  }

  environment {
    IMAGE_REPO = 'ghcr.io/sovio-id/trust-service'
  }

  stages {
    stage('Resolve target') {
      when { anyOf { branch 'develop'; branch 'main' } }
      steps {
        script {
          def t = targets[env.BRANCH_NAME]
          env.TARGET = t.name
          def missing = []
          ['AWS_REGION', 'ECS_CLUSTER', 'ECS_SERVICE', 'ECS_TASK_FAMILY', 'ECS_CONTAINER'].each { k ->
            def v = env["${t.prefix}_${k}"]
            if (!v) { missing << "${t.prefix}_${k}" } else { env[k] = v }
          }
          if (missing) { error "Missing Jenkins environment variables: ${missing.join(', ')}" }
          def sha = sh(script: 'git rev-parse --short=7 HEAD', returnStdout: true).trim()
          env.DEPLOY_TAG = params.IMAGE_TAG?.trim() ? params.IMAGE_TAG.trim() : "sha-${sha}"
          echo "Deploying ${env.IMAGE_REPO}:${env.DEPLOY_TAG} to ${env.TARGET}"
        }
      }
    }

    stage('Wait for image in GHCR') {
      when { anyOf { branch 'develop'; branch 'main' } }
      steps {
        withCredentials([usernamePassword(credentialsId: 'ghcr-read', usernameVariable: 'GH_USER', passwordVariable: 'GH_TOKEN')]) {
          // GitHub Actions builds the image in parallel; poll up to ~15 min.
          sh '''
            set -eu
            bearer=$(printf '%s' "$GH_TOKEN" | base64 | tr -d '\\n')
            for i in $(seq 1 30); do
              code=$(curl -s -o /dev/null -w '%{http_code}' \
                -H "Authorization: Bearer $bearer" \
                -H 'Accept: application/vnd.oci.image.index.v1+json, application/vnd.docker.distribution.manifest.v2+json, application/vnd.oci.image.manifest.v1+json' \
                "https://ghcr.io/v2/sovio-id/trust-service/manifests/$DEPLOY_TAG")
              [ "$code" = 200 ] && { echo "image $DEPLOY_TAG found"; exit 0; }
              echo "image not there yet (HTTP $code), retry $i/30"; sleep 30
            done
            echo "image $DEPLOY_TAG never appeared in GHCR" >&2; exit 1
          '''
        }
      }
    }

    stage('Approve production') {
      when { branch 'main' }
      steps {
        input message: "Deploy ${env.DEPLOY_TAG} to PRODUCTION?", ok: 'Deploy'
      }
    }

    stage('Deploy to ECS') {
      when { anyOf { branch 'develop'; branch 'main' } }
      steps {
        sh '''
          set -eu
          export AWS_DEFAULT_REGION="$AWS_REGION"

          aws ecs describe-task-definition --task-definition "$ECS_TASK_FAMILY" --query taskDefinition > current.json

          # point the container at the new image and drop fields register-task-definition rejects
          jq --arg c "$ECS_CONTAINER" --arg img "$IMAGE_REPO:$DEPLOY_TAG" '
              .containerDefinitions |= map(if .name == $c then .image = $img else . end)
              | del(.taskDefinitionArn, .revision, .status, .requiresAttributes, .compatibilities,
                    .registeredAt, .registeredBy)
            ' current.json > new.json

          grep -q "$IMAGE_REPO:$DEPLOY_TAG" new.json || { echo "container $ECS_CONTAINER not found in task definition" >&2; exit 1; }

          new_arn=$(aws ecs register-task-definition --cli-input-json file://new.json \\
                      --query taskDefinition.taskDefinitionArn --output text)
          echo "registered $new_arn"

          aws ecs update-service --cluster "$ECS_CLUSTER" --service "$ECS_SERVICE" --task-definition "$new_arn" >/dev/null
          aws ecs wait services-stable --cluster "$ECS_CLUSTER" --services "$ECS_SERVICE"
          echo "deployed $IMAGE_REPO:$DEPLOY_TAG to $TARGET"
        '''
      }
    }
  }

  post {
    failure { echo "Deploy of ${env.DEPLOY_TAG ?: 'unknown tag'} to ${env.TARGET ?: 'unknown'} failed. Roll back by re-running with IMAGE_TAG set to the previous sha-<short> tag." }
    cleanup { deleteDir() }
  }
}
